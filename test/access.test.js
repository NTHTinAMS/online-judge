import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { contestState, canViewProblem, submitContestId, canSeeSubmission, canSeeCode, joinContest } from '../src/access.js';
import { contestBoard, globalRanking } from '../src/scoring.js';

const H = 3600000, M = 60000, T0 = 1_000_000_000_000;
const G = JSON.stringify([{ dir: 'sample', points: 0, tests: 1, sample: true }, { dir: 'sub1', points: 100, tests: 1, sample: false }]);
const user = (id, setter = 0) => ({ id, username: 'u' + id, name: 'U' + id, setter });

function setup(format = 'icpc', { start = T0, end = T0 + 2 * H, pub = 0 } = {}) {
  const db = openDb(':memory:');
  for (const id of [1, 2, 3]) db.prepare('INSERT INTO users(id,username,name,pass,setter,created_at) VALUES(?,?,?,?,?,0)').run(id, 'u' + id, 'U' + id, 'x', id === 3 ? 1 : 0);
  for (const id of [1, 2]) db.prepare('INSERT INTO problems(id,code,title,public,groups,created_at) VALUES(?,?,?,?,?,0)').run(id, 'p' + id, 'P' + id, pub, G);
  db.prepare("INSERT INTO contests(id,name,format,start_at,end_at,invite_code,created_at) VALUES(1,'C',?,?,?,'sec',0)").run(format, start, end);
  db.prepare('INSERT INTO contest_problems VALUES(1,1,0),(1,2,1)').run();
  db.prepare('INSERT INTO participants VALUES(1,1,0)').run();
  return db;
}
const contest = (db) => db.prepare('SELECT * FROM contests WHERE id=1').get();
const sub = (db, { u, p = 1, at, score = null, verdict = null, status = 'done', c = 1 }) =>
  Number(db.prepare("INSERT INTO submissions(user_id,problem_id,contest_id,lang,source,status,verdict,score,created_at) VALUES(?,?,?,'cpp17','',?,?,?,?)").run(u, p, c, status, verdict, score, at).lastInsertRowid);

test('contestState', () => {
  const c = { start_at: 10, end_at: 20 };
  assert.deepEqual([9, 10, 19, 20].map((n) => contestState(c, n)), ['upcoming', 'running', 'running', 'ended']);
});

test('problem hidden before contest start', () => {
  const db = setup('icpc', { start: T0 + H });
  const p = db.prepare('SELECT * FROM problems WHERE id=1').get();
  assert.equal(canViewProblem(db, user(1), p, T0), false);
  assert.equal(canViewProblem(db, user(1), p, T0 + H), true);
  assert.equal(canViewProblem(db, user(2), p, T0 + H), false);
  assert.equal(canViewProblem(db, user(3, 1), p, T0), true);
  db.prepare('UPDATE problems SET public=1').run();
  assert.equal(canViewProblem(db, user(2), { ...p, public: 1 }, T0), true);
});

test('submission at end_at is practice', () => {
  const db = setup();
  const p = db.prepare('SELECT * FROM problems WHERE id=1').get();
  assert.equal(submitContestId(db, user(1), p, T0 + 2 * H), null);
  assert.equal(submitContestId(db, user(1), p, T0 + 2 * H - 1), 1);
  assert.equal(submitContestId(db, user(2), p, T0 + H), null);
  assert.equal(submitContestId(db, user(1), p, T0 - 1), null);
});

test("others' contest submissions hidden until end", () => {
  const db = setup();
  db.prepare('INSERT INTO participants VALUES(1,2,0)').run();
  const s = db.prepare('SELECT * FROM submissions WHERE id=?').get(sub(db, { u: 1, at: T0 + M, score: 0, verdict: 'WA' }));
  const mid = T0 + H;
  assert.equal(canSeeSubmission(db, user(1), s, mid), true);
  assert.equal(canSeeSubmission(db, user(2), s, mid), false);
  assert.equal(canSeeSubmission(db, user(3, 1), s, mid), true);
  assert.equal(canSeeSubmission(db, user(2), s, T0 + 2 * H), true);
  assert.equal(canSeeSubmission(db, user(2), { ...s, contest_id: null }, mid), true);
});

test('code visible to its author and to setters only', () => {
  assert.equal(canSeeCode(user(1), { user_id: 1 }), true);
  assert.equal(canSeeCode(user(2), { user_id: 1 }), false);
  assert.equal(canSeeCode(null, { user_id: 1 }), false);
  assert.equal(canSeeCode(user(3, 1), { user_id: 1 }), true);
});

test('wrong invite code', () => {
  const db = setup();
  assert.deepEqual(joinContest(db, user(2), contest(db), 'nope', T0), { error: 'Mã mời không đúng' });
  assert.deepEqual(joinContest(db, user(2), contest(db), 'sec', T0 + 2 * H), { error: 'Contest đã kết thúc' });
  assert.equal(db.prepare('SELECT COUNT(*) n FROM participants WHERE user_id=2').get().n, 0);
  assert.deepEqual(joinContest(db, user(2), contest(db), 'sec', T0), { ok: true });
  assert.deepEqual(joinContest(db, user(2), contest(db), 'sec', T0 + 1), { ok: true });
  assert.equal(db.prepare('SELECT COUNT(*) n FROM participants WHERE user_id=2').get().n, 1);
});

test('ICPC ranking', () => {
  const db = setup();
  db.prepare('INSERT INTO participants VALUES(1,2,0)').run();
  db.prepare('INSERT INTO participants VALUES(1,3,0)').run();
  sub(db, { u: 1, at: T0 + 2 * M, score: 0, verdict: 'WA' });
  sub(db, { u: 1, at: T0 + 3 * M, score: 0, verdict: 'CE' });
  sub(db, { u: 1, at: T0 + 10 * M, score: 100, verdict: 'AC' });
  sub(db, { u: 1, at: T0 + 11 * M, score: 0, verdict: 'WA' }); // after solve: ignored
  sub(db, { u: 2, at: T0 + 30 * M, score: 100, verdict: 'AC' });
  sub(db, { u: 1, p: 2, at: T0 + 40 * M, status: 'queued' });
  sub(db, { u: 1, p: 2, c: null, at: T0 + 41 * M, score: 100, verdict: 'AC' }); // practice: ignored
  const b = contestBoard(db, contest(db), T0 + H);
  assert.deepEqual(b.problems.map((p) => [p.id, p.letter, p.code, p.stat]), [[1, 'A', 'p1', { a: 2, b: 2 }], [2, 'B', 'p2', { a: 0, b: 1 }]]);
  assert.deepEqual(b.rows.map((r) => [r.user.id, r.rank, r.total, r.penalty]), [[1, 1, 1, 30], [2, 1, 1, 30], [3, 3, 0, 0]]);
  assert.deepEqual(b.rows[0].user, { id: 1, username: 'u1', name: 'U1' });
  assert.deepEqual(b.rows[0].cells, [{ kind: 'first', wrong: 1, minutes: 10 }, { kind: 'judging', wrong: 0, minutes: null }]);
  assert.deepEqual(b.rows[1].cells, [{ kind: 'solved', wrong: 0, minutes: 30 }, null]);
  assert.deepEqual(b.rows[2].cells, [null, null]);
});

test('ICPC zero-point problem never solved; tried cell', () => {
  const db = setup();
  db.prepare("UPDATE problems SET groups='[]' WHERE id=2").run();
  sub(db, { u: 1, p: 2, at: T0 + M, score: 0, verdict: 'AC' });
  sub(db, { u: 1, p: 1, at: T0 + M, score: 50, verdict: 'WA' });
  const r = contestBoard(db, contest(db), T0 + H).rows[0];
  assert.equal(r.total, 0);
  assert.deepEqual(r.cells.map((c) => [c.kind, c.wrong]), [['tried', 1], ['tried', 1]]);
});

test('IOI ranking', () => {
  const db = setup('ioi');
  db.prepare('INSERT INTO participants VALUES(1,2,0)').run();
  sub(db, { u: 1, at: T0 + M, score: 40, verdict: 'WA' });
  sub(db, { u: 1, at: T0 + 2 * M, score: 70, verdict: 'WA' });
  sub(db, { u: 1, at: T0 + 3 * M, score: 30, verdict: 'WA' });
  sub(db, { u: 1, p: 2, at: T0 + 3 * M, score: 100, verdict: 'AC' });
  sub(db, { u: 2, at: T0 + M, score: 100, verdict: 'AC' });
  sub(db, { u: 2, p: 2, at: T0 + M, score: 70, verdict: 'WA' });
  const b = contestBoard(db, contest(db), T0 + H);
  assert.deepEqual(b.rows.map((r) => [r.user.id, r.rank, r.total]), [[1, 1, 170], [2, 1, 170]]);
  assert.deepEqual(b.rows[0].cells, [{ kind: 'score', score: 70, max: 100 }, { kind: 'score', score: 100, max: 100 }]);
  assert.deepEqual(b.problems.map((p) => p.stat), [{ a: 1, b: 2 }, { a: 1, b: 2 }]);
  sub(db, { u: 2, p: 2, at: T0 + 2 * M, score: 100, verdict: 'AC' });
  assert.deepEqual(contestBoard(db, contest(db), T0 + H).rows.map((r) => [r.user.id, r.rank, r.total]), [[2, 1, 200], [1, 2, 170]]);
});

test('globalRanking counts full-score problems only', () => {
  const db = setup();
  sub(db, { u: 1, p: 1, c: null, at: 1, score: 100, verdict: 'AC' });
  sub(db, { u: 1, p: 1, c: null, at: 2, score: 100, verdict: 'AC' }); // duplicate: distinct problems
  sub(db, { u: 1, p: 2, c: null, at: 3, score: 100, verdict: 'AC' });
  sub(db, { u: 2, p: 1, c: null, at: 1, score: 100, verdict: 'AC' });
  sub(db, { u: 2, p: 2, c: null, at: 1, score: 99, verdict: 'WA' });
  sub(db, { u: 3, p: 1, c: null, at: 1, score: 0, verdict: 'WA' });
  assert.deepEqual(globalRanking(db).map((r) => [r.rank, r.user.id, r.solved]), [[1, 1, 2], [2, 2, 1]]);
  assert.deepEqual(globalRanking(db)[0].user, { id: 1, username: 'u1', name: 'U1' });
});

test('null (logged-out) viewer', () => {
  const db = setup();
  const s = (id) => db.prepare('SELECT * FROM submissions WHERE id=?').get(id);
  const practice = s(sub(db, { u: 1, c: null, at: 1, score: 0, verdict: 'WA' }));
  assert.equal(canSeeSubmission(db, null, practice, T0), false); // problem not public
  db.prepare('UPDATE problems SET public=1').run();
  assert.equal(canSeeSubmission(db, null, practice, T0), true);
  const inContest = s(sub(db, { u: 1, at: T0 + M, score: 0, verdict: 'WA' }));
  assert.equal(canSeeSubmission(db, null, inContest, T0 + H), false);
  assert.equal(canSeeSubmission(db, null, inContest, T0 + 2 * H), true);
  assert.equal(canSeeCode(null, practice), false);
  assert.equal(submitContestId(db, null, { id: 1 }, T0 + H), null);
});
