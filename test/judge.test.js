import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { EventEmitter } from 'node:events';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from '../src/db.js';
import { scoreSubmission } from '../src/scoring.js';
import { nextQueued, requeueStuck, enqueueRejudge, hasPending, judgeSubmission, compileChecker, runCode, startWorker, removeStaleContainers, spawnRunner as dockerRunner, io } from '../src/judge.js';

const skip = spawnSync('docker', ['info']).status !== 0 && 'docker not running';
const G = [{ dir: 'sample', points: 0, tests: 1, sample: true }, { dir: 'sub1', points: 40, tests: 2, sample: false }, { dir: 'sub2', points: 60, tests: 2, sample: false }];
const r = (g, t, v, extra = {}) => ({ g, t, v, time_ms: 10, mem_kb: 100, note: '', ...extra });
const allAC = [r(0, 1, 'AC'), r(1, 1, 'AC'), r(1, 2, 'AC'), r(2, 1, 'AC'), r(2, 2, 'AC')];

test('scoreSubmission', () => {
  assert.deepEqual(scoreSubmission(G, [r(0, 1, 'AC'), r(1, 1, 'AC'), r(1, 2, 'AC'), r(2, 1, 'AC'), r(2, 2, 'TLE', { time_ms: 1000 })]), { score: 40, verdict: 'TLE', time_ms: 1000, memory_kb: 100 });
  assert.deepEqual(scoreSubmission(G, allAC), { score: 100, verdict: 'AC', time_ms: 10, memory_kb: 100 });
  assert.equal(scoreSubmission(G, [r(0, 1, 'WA'), r(1, 1, 'AC'), r(1, 2, 'AC'), r(2, 1, 'AC'), r(2, 2, 'AC')]).verdict, 'WA');
  assert.equal(scoreSubmission(G, [r(0, 1, 'WA'), r(1, 1, 'AC'), r(1, 2, 'AC'), r(2, 1, 'AC'), r(2, 2, 'AC')]).score, 100);
  // skipped tests count as not-AC but never as the verdict
  assert.deepEqual(scoreSubmission(G, [r(0, 1, 'AC'), r(1, 1, 'AC'), r(1, 2, 'AC'), r(2, 1, 'WA'), r(2, 2, 'SK', { time_ms: 0 })]).verdict, 'WA');
});

test('scoreSubmission: a per-test group scores each accepted test', () => {
  const F = [{ dir: 'all', points: 100, tests: 3, sample: false, batch: false }];
  assert.deepEqual(scoreSubmission(F, [r(0, 1, 'AC'), r(0, 2, 'WA'), r(0, 3, 'AC')]), { score: 66.67, verdict: 'WA', time_ms: 10, memory_kb: 100 });
  assert.equal(scoreSubmission(F, [r(0, 1, 'AC'), r(0, 2, 'AC'), r(0, 3, 'AC')]).score, 100);
});

function setup() {
  const db = openDb(':memory:');
  db.prepare("INSERT INTO users(id,username,name,pass,created_at) VALUES(1,'a','A','x',0),(2,'b','B','x',0)").run();
  db.prepare('INSERT INTO problems(id,code,title,groups,created_at) VALUES(1,?,?,?,0)').run('p', 'P', JSON.stringify(G));
  return db;
}
const addSub = (db, { user = 1, status = 'queued', rejudge = 0 } = {}) =>
  Number(db.prepare("INSERT INTO submissions(user_id,problem_id,lang,source,status,rejudge,created_at) VALUES(?,1,'cpp17','int main(){}',?,?,0)").run(user, status, rejudge).lastInsertRowid);
const get = (db, id) => db.prepare('SELECT * FROM submissions WHERE id=?').get(id);
const prob = (db) => db.prepare('SELECT * FROM problems WHERE id=1').get();
const fake = (lines, { gate, throwAt } = {}) => async function* (args) {
  fake.args = args;
  for (const [i, l] of lines.entries()) {
    if (i === throwAt) throw new Error('runner crashed');
    if (gate && i === gate.at) await gate.p;
    yield l;
  }
};
const dataDir = tmpdir();

test('judgeSubmission streams results', async () => {
  const db = setup(); const id = addSub(db);
  let release; const gate = { at: 3, p: new Promise((ok) => (release = ok)) };
  const lines = [{ compile: 'ok' }, r(0, 1, 'AC'), r(1, 1, 'AC'), ...allAC.slice(2), { done: true }];
  const seen = [];
  const run = fake(lines, { gate });
  const spawn = async function* (a) { for await (const l of run(a)) { yield l; if (l.t) seen.push(l); } };
  const p = judgeSubmission(db, get(db, id), prob(db), { dataDir, spawnRunner: spawn });
  while (seen.length < 2) await new Promise((ok) => setTimeout(ok, 5));
  await new Promise((ok) => setTimeout(ok, 20));
  const mid = get(db, id);
  assert.equal(mid.status, 'judging');
  assert.equal(JSON.parse(mid.results).length, 2);
  release(); await p;
  const end = get(db, id);
  assert.equal(end.status, 'done'); assert.equal(end.verdict, 'AC'); assert.equal(end.score, 100);
  assert.match(fake.args.name, /^cham-\d+-/);
});

test('note only kept for sample groups', async () => {
  const db = setup(); const id = addSub(db);
  const lines = [{ compile: 'ok' }, r(0, 1, 'WA', { note: 'sample note', out: '5' }), r(1, 1, 'WA', { note: 'secret answer' }), r(1, 2, 'SK'), r(2, 1, 'AC'), r(2, 2, 'AC'), { done: true }];
  await judgeSubmission(db, get(db, id), prob(db), { dataDir, spawnRunner: fake(lines) });
  const res = JSON.parse(get(db, id).results);
  assert.equal(res[0].note, 'sample note'); assert.equal(res[0].out, '5');
  assert.ok(!('note' in res[1]) || res[1].note === '');
  assert.ok(!JSON.stringify(res).includes('secret answer'));
});

test('compile error', async () => {
  const db = setup(); const id = addSub(db);
  await judgeSubmission(db, get(db, id), prob(db), { dataDir, spawnRunner: fake([{ compile: 'error', log: 'oops' }]) });
  const s = get(db, id);
  assert.deepEqual([s.status, s.verdict, s.score, s.compile_log], ['done', 'CE', 0, 'oops']);
});

test('runner crash → IE, job dir removed', async () => {
  const db = setup(); const id = addSub(db);
  const before = readdirSync(tmpdir()).filter((n) => n.startsWith('cham-job-')).length;
  await judgeSubmission(db, get(db, id), prob(db), { dataDir, spawnRunner: fake([{ compile: 'ok' }, r(0, 1, 'AC')], { throwAt: 1 }) });
  const s = get(db, id);
  assert.deepEqual([s.status, s.verdict], ['done', 'IE']);
  assert.equal(readdirSync(tmpdir()).filter((n) => n.startsWith('cham-job-')).length, before);
});

test('missing done → IE', async () => {
  const db = setup(); const id = addSub(db);
  await judgeSubmission(db, get(db, id), prob(db), { dataDir, spawnRunner: fake([{ compile: 'ok' }, r(0, 1, 'AC')]) });
  assert.equal(get(db, id).verdict, 'IE');
});

test('watchdog aborts a hung runner → IE', async () => {
  const db = setup(); const id = addSub(db);
  let aborted = false;
  const hang = async function* ({ signal }) { signal.addEventListener('abort', () => (aborted = true)); yield { compile: 'ok' }; await new Promise(() => {}); };
  await judgeSubmission(db, get(db, id), prob(db), { dataDir, spawnRunner: hang, watchdogMs: 100, graceMs: 50 });
  assert.equal(get(db, id).verdict, 'IE'); assert.ok(aborted);
});

test('compileChecker', async () => {
  const ok = await compileChecker(Buffer.from('x'), { spawnRunner: fake([{ checker: Buffer.from('BIN').toString('base64') }]) });
  assert.deepEqual([ok.ok, ok.binary.toString()], [true, 'BIN']);
  const bad = await compileChecker(Buffer.from('x'), { spawnRunner: fake([{ compile: 'error', log: 'bad' }]) });
  assert.deepEqual(bad, { ok: false, log: 'bad' });
});

test('queue order, hasPending, requeueStuck, enqueueRejudge', () => {
  const db = setup();
  addSub(db, { rejudge: 1 }); addSub(db, { rejudge: 1 }); addSub(db, { rejudge: 1 }); const n = addSub(db);
  assert.equal(nextQueued(db).id, n);
  assert.equal(hasPending(db, 2), false);
  assert.equal(hasPending(db, 1), true);
  db.exec("UPDATE submissions SET status='judging' WHERE id=4");
  requeueStuck(db);
  assert.equal(get(db, 4).status, 'queued');
  db.exec("UPDATE submissions SET status='done', verdict='AC', score=100, results='[1]'");
  enqueueRejudge(db, 1);
  const s = get(db, 1);
  assert.deepEqual([s.status, s.rejudge, s.verdict, s.score, s.results], ['queued', 1, null, null, '[]']);
  assert.equal(nextQueued(db).id, 1);
  assert.equal(hasPending(db, 1), false);
});

test('startWorker judges queued submissions', async () => {
  const db = setup(); const id = addSub(db);
  const w = startWorker(db, { dataDir, spawnRunner: fake([{ compile: 'error', log: 'x' }]) });
  for (let i = 0; i < 100 && get(db, id).status !== 'done'; i++) await new Promise((ok) => setTimeout(ok, 20));
  w.stop();
  assert.equal(get(db, id).verdict, 'CE');
});

test('worker survives a db error', async () => {
  const db = setup(); const id = addSub(db);
  let thrown = false;
  const flaky = new Proxy(db, { get: (o, k) => (k === 'prepare' ? (sql) => { if (!thrown && sql.includes("status='queued'")) { thrown = true; throw new Error('SQLITE_BUSY'); } return o.prepare(sql); } : o[k].bind(o)) });
  const w = startWorker(flaky, { dataDir, spawnRunner: fake([{ compile: 'error', log: 'x' }]) });
  for (let i = 0; i < 100 && get(db, id).status !== 'done'; i++) await new Promise((ok) => setTimeout(ok, 20));
  w.stop();
  assert.ok(thrown); assert.equal(get(db, id).verdict, 'CE');
});

function fakeDocker({ exitAfter }) {
  const calls = [], logs = [];
  const orig = [io.spawn, io.execFile, console.error];
  io.spawn = () => {
    const c = new EventEmitter();
    c.exitCode = null; c.stderr = Readable.from([]);
    c.stdout = new Readable({ read() {} });
    const end = (code) => { c.exitCode = code; c.stdout.push(null); setTimeout(() => c.emit('close', code), 1); };
    c.kill = () => end(137);
    if (exitAfter != null) { c.stdout.push('{"done":true}\n'); setTimeout(() => end(0), exitAfter); }
    return c;
  };
  io.execFile = (cmd, args, o, cb) => { calls.push(args); cb(); };
  console.error = (...a) => logs.push(a);
  return { calls, logs, restore: () => ([io.spawn, io.execFile, console.error] = orig) };
}
const a0 = { problemDir: 'p', jobDir: 'j', memory_mb: 64, hasChecker: false, name: 'cham-x' };

test('clean exit: no docker rm, nothing logged', async () => {
  const f = fakeDocker({ exitAfter: 20 });
  // early return() (break) while the child is still running
  try { for await (const l of dockerRunner(a0)) { assert.ok(l.done); break; } } finally { f.restore(); }
  assert.deepEqual(f.calls, []); assert.deepEqual(f.logs, []);
});

test('abort: docker rm -f is called', async () => {
  const f = fakeDocker({}); const ac = new AbortController();
  try {
    const it = dockerRunner({ ...a0, signal: ac.signal });
    const p = it.next();
    ac.abort();
    await p;
  } finally { f.restore(); }
  assert.deepEqual(f.calls, [['rm', '-f', 'cham-x']]);
});

test('removeStaleContainers removes leftover judge containers and tolerates missing docker', async () => {
  const orig = io.execFile, calls = [];
  try {
    io.execFile = (cmd, args, o, cb) => { calls.push(args); cb(null, args[0] === 'ps' ? 'abc\ndef\n' : ''); };
    await removeStaleContainers();
    assert.deepEqual(calls, [['ps', '-q', '--filter', 'name=^cham-'], ['rm', '-f', 'abc', 'def']]);
    calls.length = 0;
    io.execFile = (cmd, args, o, cb) => { calls.push(args); cb(Object.assign(new Error('spawn docker ENOENT'), { code: 'ENOENT' }), ''); };
    await removeStaleContainers();
    assert.equal(calls.length, 1);
  } finally { io.execFile = orig; }
});

test('end-to-end AC through docker', { skip }, async () => {
  const dd = mkdtempSync(join(tmpdir(), 'cham-e2e-'));
  try {
    for (const [d, i, o] of [['sample', '1 2\n', '3\n'], ['sub1', '2 3\n', '5\n']]) {
      mkdirSync(join(dd, 'problems', '1', 'tests', d), { recursive: true });
      writeFileSync(join(dd, 'problems', '1', 'tests', d, '1.in'), i);
      writeFileSync(join(dd, 'problems', '1', 'tests', d, '1.out'), o);
    }
    const db = setup();
    db.prepare('UPDATE problems SET groups=? WHERE id=1').run(JSON.stringify([{ dir: 'sample', points: 0, tests: 1, sample: true }, { dir: 'sub1', points: 100, tests: 1, sample: false }]));
    const id = addSub(db);
    db.prepare('UPDATE submissions SET source=? WHERE id=?').run('#include <cstdio>\nint main(){long long a,b;scanf("%lld %lld",&a,&b);printf("%lld\\n",a+b);}', id);
    await judgeSubmission(db, get(db, id), prob(db), { dataDir: dd, spawnRunner: dockerRunner });
    const s = get(db, id);
    assert.deepEqual([s.status, s.verdict, s.score], ['done', 'AC', 100]);
    assert.equal(JSON.parse(s.results).length, 2);
  } finally { rmSync(dd, { recursive: true, force: true }); }
});

test('runCode with docker: custom input comes back as output, samples compare', { skip }, async () => {
  const p = { time_ms: 1000, memory_mb: 256 };
  const r = await runCode(p, { lang: 'py3', source: 'print(input())', tests: [{ in: 'xin chao\n', out: null }, { in: '7\n', out: '7\n' }, { in: '7\n', out: '8\n' }] }, {});
  assert.deepEqual(r.results.map((x) => x.v), ['WA', 'AC', 'WA']);
  assert.equal(r.results[0].out, 'xin chao\n');
  assert.ok((await runCode(p, { lang: 'cpp17', source: 'int main(){', tests: [{ in: '' }] })).compile_log);
});
