import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { scoreSubmission } from './scoring.js';

export const nextQueued = (db) => db.prepare("SELECT * FROM submissions WHERE status='queued' ORDER BY rejudge, id LIMIT 1").get() ?? null;
export const requeueStuck = (db) => db.exec("UPDATE submissions SET status='queued' WHERE status='judging'");
export const hasPending = (db, userId) => !!db.prepare("SELECT 1 FROM submissions WHERE user_id=? AND rejudge=0 AND status IN ('queued','judging')").get(userId);
export const enqueueRejudge = (db, problemId) => db.prepare(
  "UPDATE submissions SET status='queued', rejudge=1, verdict=NULL, score=NULL, time_ms=NULL, memory_kb=NULL, results='[]', compile_log=NULL WHERE problem_id=? AND status='done'").run(problemId);

// The exact Task 3 container contract. Killing docker.exe does not stop the container on Windows, so abort = `docker rm -f`.
export async function* spawnRunner({ problemDir, jobDir, memory_mb, hasChecker, name, signal }) {
  const mem = `${memory_mb + 256}m`;
  const args = ['run', '--rm', '--name', name, '--network', 'none', '--cpus', '1', '--memory', mem, '--memory-swap', mem, '--pids-limit', '64',
    '--read-only', '--tmpfs', '/work:rw,exec,size=320m', '--tmpfs', '/tmp:rw,size=64m',
    '--cap-drop', 'ALL', '--cap-add', 'SETUID', '--cap-add', 'SETGID', '--cap-add', 'CHOWN', '--cap-add', 'KILL', '--cap-add', 'DAC_OVERRIDE',
    '--security-opt', 'no-new-privileges', '-v', `${join(problemDir, 'tests')}:/secret/tests:ro`, '-v', `${jobDir}:/secret/job:ro`,
    ...(hasChecker ? ['-v', `${join(problemDir, 'checker')}:/secret/checker:ro`] : []), 'cham-judge'];
  const child = spawn('docker', args, { stdio: ['ignore', 'pipe', 'ignore'] });
  const exited = new Promise((ok) => child.on('close', ok));
  child.on('error', () => {}); // surfaces as a missing `done` → IE
  const kill = () => { spawnSync('docker', ['rm', '-f', name], { stdio: 'ignore' }); child.kill(); };
  signal?.addEventListener('abort', kill);
  try {
    for await (const line of createInterface({ input: child.stdout })) if (line.trim()) yield JSON.parse(line);
    await exited;
  } finally {
    if (child.exitCode === null) kill();
  }
}

// Feeds runner lines to onLine until it returns false, the runner ends, or `ms` pass (then throws after `docker rm -f`).
async function consume(runner, args, ms, onLine) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), ms);
  const aborted = new Promise((ok) => ac.signal.addEventListener('abort', () => ok('abort')));
  const it = runner({ ...args, signal: ac.signal })[Symbol.asyncIterator]();
  try {
    for (;;) {
      const x = await Promise.race([it.next(), aborted]);
      if (x === 'abort') throw new Error('watchdog timeout');
      if (x.done || onLine(x.value) === false) return;
    }
  } catch (e) {
    ac.abort();
    throw e;
  } finally {
    clearTimeout(timer);
    it.return?.().catch(() => {});
  }
}

const newName = (tag) => `cham-${tag}-${randomBytes(4).toString('hex')}`;

export async function judgeSubmission(db, sub, problem, { dataDir, spawnRunner: runner = spawnRunner, watchdogMs }) {
  const groups = JSON.parse(problem.groups);
  const jobDir = mkdtempSync(join(tmpdir(), 'cham-job-'));
  const results = [];
  let outcome = null, compile_log = null, finished = false;
  db.prepare("UPDATE submissions SET status='judging', results='[]' WHERE id=?").run(sub.id);
  try {
    writeFileSync(join(jobDir, 'job.json'), JSON.stringify({ lang: sub.lang, time_ms: problem.time_ms, memory_mb: problem.memory_mb, checker: !!problem.has_checker,
      groups: groups.map((g) => ({ dir: g.dir, tests: g.tests, sample: !!g.sample })) }));
    writeFileSync(join(jobDir, 'source'), sub.source);
    const total = groups.reduce((s, g) => s + g.tests, 0);
    const ms = watchdogMs ?? 15000 + total * (3 * problem.time_ms + 1000) + 30000;
    await consume(runner, { problemDir: join(dataDir, 'problems', String(problem.id)), jobDir, memory_mb: problem.memory_mb, hasChecker: !!problem.has_checker, name: newName(sub.id) }, ms, (l) => {
      if (l.compile === 'error') { outcome = 'CE'; compile_log = l.log ?? ''; return false; }
      if (l.done) { finished = true; return false; }
      if ('v' in l) {
        // a testlib note on a hidden test can reveal the expected answer
        if (!groups[l.g]?.sample) delete l.note;
        results.push(l);
        db.prepare('UPDATE submissions SET results=? WHERE id=?').run(JSON.stringify(results), sub.id);
      }
    });
  } catch { outcome = 'IE'; } finally {
    rmSync(jobDir, { recursive: true, force: true });
  }
  if (outcome === 'CE') db.prepare("UPDATE submissions SET status='done', verdict='CE', score=0, compile_log=? WHERE id=?").run(compile_log, sub.id);
  else if (outcome === 'IE' || !finished) db.prepare("UPDATE submissions SET status='done', verdict='IE', score=0, results=? WHERE id=?").run(JSON.stringify(results), sub.id);
  else {
    const s = scoreSubmission(groups, results);
    db.prepare("UPDATE submissions SET status='done', verdict=?, score=?, time_ms=?, memory_kb=?, results=? WHERE id=?").run(s.verdict, s.score, s.time_ms, s.memory_kb, JSON.stringify(results), sub.id);
  }
}

export async function compileChecker(source, { spawnRunner: runner = spawnRunner }) {
  const dir = mkdtempSync(join(tmpdir(), 'cham-chk-'));
  let res = { ok: false, log: 'Không biên dịch được checker' };
  try {
    mkdirSync(join(dir, 'tests')); // the runner still expects /secret/tests; mount an empty dir
    mkdirSync(join(dir, 'job'));
    writeFileSync(join(dir, 'job', 'job.json'), JSON.stringify({ compile_checker: true }));
    writeFileSync(join(dir, 'job', 'source'), source);
    await consume(runner, { problemDir: dir, jobDir: join(dir, 'job'), memory_mb: 256, hasChecker: false, name: newName('chk') }, 60000, (l) => {
      if (l.checker) res = { ok: true, binary: Buffer.from(l.checker, 'base64') };
      else if (l.compile === 'error') res = { ok: false, log: l.log };
      else return;
      return false;
    });
  } catch { /* res stays the generic failure */ } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return res;
}

export function startWorker(db, opts) {
  let stopped = false;
  (async () => {
    while (!stopped) {
      const sub = nextQueued(db);
      if (!sub) { await new Promise((ok) => setTimeout(ok, 500)); continue; }
      const problem = db.prepare('SELECT * FROM problems WHERE id=?').get(sub.problem_id);
      try {
        if (!problem) throw new Error('problem gone');
        await judgeSubmission(db, sub, problem, opts);
      } catch (e) {
        console.error('judge failed', e);
        db.prepare("UPDATE submissions SET status='done', verdict='IE', score=0 WHERE id=?").run(sub.id);
      }
    }
  })();
  return { stop: () => { stopped = true; } };
}
