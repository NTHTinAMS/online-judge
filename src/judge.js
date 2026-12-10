import { spawn, execFile } from 'node:child_process';
import { createInterface } from 'node:readline';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { scoreSubmission } from './scoring.js';

// swappable in tests
export const io = { spawn, execFile };

export const nextQueued = (db) => db.prepare("SELECT * FROM submissions WHERE status='queued' ORDER BY rejudge, id LIMIT 1").get() ?? null;
export const requeueStuck = (db) => db.exec("UPDATE submissions SET status='queued' WHERE status='judging'");
export const hasPending = (db, userId) => !!db.prepare("SELECT 1 FROM submissions WHERE user_id=? AND rejudge=0 AND status IN ('queued','judging')").get(userId);
// where: SQL over submissions. Only finished rows: a queued or judging row belongs to the worker.
export const requeue = (db, where, ...args) => db.prepare(
  `UPDATE submissions SET status='queued', rejudge=1, verdict=NULL, score=NULL, time_ms=NULL, memory_kb=NULL, results='[]', compile_log=NULL WHERE status='done' AND (${where})`).run(...args);
export const enqueueRejudge = (db, problemId) => requeue(db, 'problem_id=?', problemId);

// A restart mid-judge leaves the old container running (on Windows killing node does not stop it). Never rejects.
// By name, not image: after a rebuild the old container no longer matches ancestor=cham-judge.
// shortcut: removes every running cham-* container on this Docker host, so two Chấm servers on one host disturb each other; label containers per server if that is ever needed
export const removeStaleContainers = () => new Promise((ok) =>
  io.execFile('docker', ['ps', '-q', '--filter', 'name=^cham-'], { timeout: 10000 }, (err, out) => {
    const ids = String(out ?? '').split(/\s+/).filter(Boolean);
    if (err || !ids.length) return ok();
    io.execFile('docker', ['rm', '-f', ...ids], { timeout: 10000 }, () => ok());
  }));

// The exact Task 3 container contract. Killing docker.exe does not stop the container on Windows, so abort = `docker rm -f`.
export async function* spawnRunner({ problemDir, jobDir, memory_mb, hasChecker, name, signal }) {
  const mem = `${memory_mb + 256}m`;
  const args = ['run', '--rm', '--name', name, '--network', 'none', '--cpus', '1', '--memory', mem, '--memory-swap', mem, '--pids-limit', '64',
    '--read-only', '--tmpfs', '/work:rw,exec,size=320m', '--tmpfs', '/tmp:rw,size=64m',
    '--cap-drop', 'ALL', '--cap-add', 'SETUID', '--cap-add', 'SETGID', '--cap-add', 'CHOWN', '--cap-add', 'KILL', '--cap-add', 'DAC_OVERRIDE',
    '--security-opt', 'no-new-privileges', '-v', `${join(problemDir, 'tests')}:/secret/tests:ro`, '-v', `${jobDir}:/secret/job:ro`,
    ...(hasChecker ? ['-v', `${join(problemDir, 'checker')}:/secret/checker:ro`] : []), 'cham-judge'];
  const child = io.spawn('docker', args, { stdio: ['ignore', 'pipe', 'pipe'] });
  const exited = new Promise((ok) => child.on('close', ok));
  let tail = '';
  child.stderr.on('data', (d) => { tail = (tail + d).slice(-4096); });
  child.on('error', (e) => { tail += String(e); }); // surfaces as a missing `done` -> IE
  let killing; // idempotent: runs `docker rm -f` once (async, 10 s cap)
  const kill = () => killing ??= new Promise((ok) => io.execFile('docker', ['rm', '-f', name], { timeout: 10000 }, () => { child.kill(); ok(); }));
  signal?.addEventListener('abort', kill);
  try {
    for await (const line of createInterface({ input: child.stdout })) if (line.trim()) yield JSON.parse(line);
  } finally {
    if (child.exitCode === null) { // give a clean exit 5 s before resorting to `docker rm -f`
      let t;
      await Promise.race([exited, new Promise((ok) => { t = setTimeout(ok, 5000); })]);
      clearTimeout(t);
    }
    if (child.exitCode === null) await kill();
    if (killing || child.exitCode) console.error(`docker runner ${name} failed:`, tail.trim());
  }
}

// Feeds runner lines to onLine until it returns false, the runner ends, or `ms` pass (then throws after `docker rm -f`).
async function consume(runner, args, ms, onLine, graceMs = 12000) {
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
    // let the runner's own cleanup (docker rm -f) finish before the caller deletes the job dir
    await Promise.race([it.return?.().catch(() => {}), new Promise((ok) => setTimeout(ok, graceMs).unref())]);
  }
}

const newName = (tag) => `cham-${tag}-${randomBytes(4).toString('hex')}`;

export async function judgeSubmission(db, sub, problem, { dataDir, spawnRunner: runner = spawnRunner, watchdogMs, graceMs }) {
  const groups = JSON.parse(problem.groups);
  const jobDir = mkdtempSync(join(tmpdir(), 'cham-job-'));
  const results = [];
  let outcome = null, compile_log = null, finished = false;
  db.prepare("UPDATE submissions SET status='judging', results='[]' WHERE id=?").run(sub.id);
  try {
    writeFileSync(join(jobDir, 'job.json'), JSON.stringify({ lang: sub.lang, time_ms: problem.time_ms, memory_mb: problem.memory_mb, checker: !!problem.has_checker,
      groups: groups.map((g) => ({ dir: g.dir, tests: g.tests, sample: !!g.sample, batch: g.batch !== false })) }));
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
    }, graceMs);
  } catch { outcome = 'IE'; } finally {
    try { rmSync(jobDir, { recursive: true, force: true }); } catch (e) { console.error('cannot remove', jobDir, e.code); } // Windows EBUSY must not turn a verdict into IE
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
      else if (l.compile === 'error') res = { ok: false, log: l.log ?? '' };
      else return;
      return false;
    });
  } catch { /* res stays the generic failure */ } finally {
    try { rmSync(dir, { recursive: true, force: true }); } catch (e) { console.error('cannot remove', dir, e.code); }
  }
  return res;
}

// "Chạy thử": tests [{in, out?}] run as one per-test sample group, so the runner (unchanged) keeps going after a failure
// and returns the program's output on every non-AC test; a missing `out` is written empty, so any printed text shows as WA + out.
// shortcut: compares by tokens even when the problem has a checker, so a sample with several valid answers can show WA; mount the checker if that matters
export async function runCode(problem, { lang, source, tests }, { spawnRunner: runner = spawnRunner } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'cham-run-'));
  const results = [];
  let res = { error: 'Máy chấm gặp lỗi, hãy thử lại' };
  try {
    mkdirSync(join(dir, 'tests', 'run'), { recursive: true }); // never the real tests: they hold hidden data
    mkdirSync(join(dir, 'job'));
    tests.forEach((t, i) => {
      writeFileSync(join(dir, 'tests', 'run', `${i + 1}.in`), t.in);
      writeFileSync(join(dir, 'tests', 'run', `${i + 1}.out`), t.out ?? '');
    });
    writeFileSync(join(dir, 'job', 'job.json'), JSON.stringify({ lang, time_ms: problem.time_ms, memory_mb: problem.memory_mb, checker: false,
      groups: [{ dir: 'run', tests: tests.length, sample: true, batch: false }] }));
    writeFileSync(join(dir, 'job', 'source'), source);
    const ms = 15000 + tests.length * (3 * problem.time_ms + 1000) + 30000;
    await consume(runner, { problemDir: dir, jobDir: join(dir, 'job'), memory_mb: problem.memory_mb, hasChecker: false, name: newName('run') }, ms, (l) => {
      if (l.compile === 'error') { res = { compile_log: l.log ?? '' }; return false; }
      if (l.done) { res = { results }; return false; }
      if ('v' in l) results.push(l);
    });
  } catch { /* res stays the generic failure */ } finally {
    try { rmSync(dir, { recursive: true, force: true }); } catch (e) { console.error('cannot remove', dir, e.code); }
  }
  return res;
}

export function startWorker(db, opts) {
  let stopped = false;
  const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
  (async () => {
    while (!stopped) {
      let sub;
      try {
        sub = nextQueued(db);
        if (!sub) { await sleep(500); continue; }
        const problem = db.prepare('SELECT * FROM problems WHERE id=?').get(sub.problem_id);
        if (!problem) throw new Error('problem gone');
        await judgeSubmission(db, sub, problem, opts);
      } catch (e) {
        console.error('judge worker error', e);
        try { if (sub) db.prepare("UPDATE submissions SET status='done', verdict='IE', score=0 WHERE id=?").run(sub.id); } catch (e2) { console.error(e2); }
        await sleep(200);
      }
    }
  })();
  return { stop: () => { stopped = true; } };
}
