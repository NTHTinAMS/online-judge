import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { startTestServer, makeZip } from './helpers.js';
import { contestBoard } from '../src/scoring.js';

const ok = { checker: Buffer.from('BIN').toString('base64') };
const fake = (lines) => async function* () { yield* lines; };
const form = (o) => new URLSearchParams(o).toString();
const FORM = { 'content-type': 'application/x-www-form-urlencoded' };
const P = { code: 'cap_doi', title: 'Cặp đôi', legend: 'L', input: 'I', output: 'O', notes: '', time_ms: '1000', memory_mb: '256', public: 'on' };

async function setup(lines = [ok]) {
  const s = await startTestServer({ spawnRunner: fake(lines) });
  const cookie = s.signup('teacher', { setter: true });
  const req = (path, { method = 'GET', body, headers = {}, as = cookie } = {}) =>
    fetch(s.url + path, { method, body, headers: { cookie: as, ...headers }, redirect: 'manual' });
  const post = (path, o, as) => req(path, { method: 'POST', body: form(o), headers: FORM, as });
  return { ...s, cookie, req, post };
}
const zipBody = (extra = []) => makeZip([['sample/1.in', '1'], ['sample/1.out', '2'], ['sub1/1.in', '3'], ['sub1/1.out', '4'], ['sub2/1.in', '5'], ['sub2/1.out', '6'], ...extra]);
const upload = (t, code, body) => t.req(`/admin/problems/${code}/tests`, { method: 'POST', body, headers: { 'content-type': 'application/zip' } });

test('non-setter gets 403, anonymous is sent to login', async () => {
  const t = await setup();
  try {
    const u = t.signup('student');
    assert.equal((await t.req('/admin', { as: u })).status, 403);
    assert.equal((await t.post('/admin/problems/new', P, u)).status, 403);
    const anon = await fetch(t.url + '/admin', { redirect: 'manual' });
    assert.equal(anon.status, 302);
    assert.match(anon.headers.get('location'), /^\/login\?next=%2Fadmin$/);
    assert.equal((await t.req('/admin')).status, 200);
  } finally { await t.close(); }
});

test('create problem uppercases the code; invalid input keeps the form values', async () => {
  const t = await setup();
  try {
    const r = await t.post('/admin/problems/new', P);
    assert.equal(r.status, 303);
    const row = t.db.prepare('SELECT * FROM problems').get();
    assert.equal(row.code, 'CAP_DOI');
    assert.equal(row.public, 1);
    assert.equal(row.title, 'Cặp đôi');
    const bad = await t.post('/admin/problems/new', { ...P, code: 'a b', title: 'Giữ lại <b>' });
    assert.equal(bad.status, 400);
    const page = await bad.text();
    assert.match(page, /Mã bài/);
    assert.match(page, /value="Giữ lại &lt;b&gt;"/);
    assert.equal((await t.post('/admin/problems/new', { ...P, time_ms: '5' })).status, 400);
    assert.equal((await t.post('/admin/problems/new', P)).status, 400); // duplicate code
    assert.equal(t.db.prepare('SELECT COUNT(*) n FROM problems').get().n, 1);
  } finally { await t.close(); }
});

test('edit problem saves group points and notes', async () => {
  const t = await setup();
  try {
    await t.post('/admin/problems/new', P);
    assert.equal((await upload(t, 'CAP_DOI', zipBody())).status, 200);
    const r = await t.post('/admin/problems/CAP_DOI', { ...P, public: '', title: 'Mới', gp_1: '40', gn_1: 'n ≤ 10', gp_2: '60' });
    assert.equal(r.status, 303);
    const row = t.db.prepare('SELECT * FROM problems').get();
    assert.equal(row.title, 'Mới');
    assert.equal(row.public, 0);
    assert.deepEqual(JSON.parse(row.groups).map((g) => [g.points, g.note]), [[0, ''], [40, 'n ≤ 10'], [60, '']]);
    assert.match(await (await t.req('/admin/problems/CAP_DOI')).text(), /100/);
  } finally { await t.close(); }
});

test('upload test zip: files, groups, checker; re-upload keeps points', async () => {
  const t = await setup();
  try {
    await t.post('/admin/problems/new', P);
    const r = await upload(t, 'CAP_DOI', zipBody([['checker.cpp', 'int main(){}']]));
    assert.equal(r.status, 200);
    const { groups } = await r.json();
    assert.deepEqual(groups.map((g) => g.label), ['Ví dụ', 'Subtask 1', 'Subtask 2']);
    const id = t.db.prepare('SELECT id FROM problems').get().id;
    const dir = join(t.dataDir, 'problems', String(id));
    assert.equal(readFileSync(join(dir, 'tests/sample/1.in'), 'utf8'), '1');
    assert.equal(readFileSync(join(dir, 'checker'), 'utf8'), 'BIN');
    assert.equal(t.db.prepare('SELECT has_checker h FROM problems').get().h, 1);
    await t.post('/admin/problems/CAP_DOI', { ...P, gp_1: '30', gp_2: '70' });
    const again = await (await upload(t, 'CAP_DOI', makeZip([['sub1/1.in', 'a'], ['sub1/1.out', 'b'], ['sub3/1.in', 'a'], ['sub3/1.out', 'b']]))).json();
    assert.deepEqual(again.groups.map((g) => [g.dir, g.points]), [['sub1', 30], ['sub3', 0]]);
    assert.equal(readFileSync(join(dir, 'tests/sub1/1.in'), 'utf8'), 'a');
    assert.ok(!existsSync(join(dir, 'tests/sample')));
    assert.ok(!existsSync(join(dir, 'checker')));
    assert.equal(t.db.prepare('SELECT has_checker h FROM problems').get().h, 0);
  } finally { await t.close(); }
});

test('upload renumbers a gapped zip to 1..n on disk', async () => {
  const t = await setup();
  try {
    await t.post('/admin/problems/new', P);
    const r = await upload(t, 'CAP_DOI', makeZip([['sub1/3.in', 'x'], ['sub1/3.out', 'y'], ['sub1/7.in', 'p'], ['sub1/7.out', 'q']]));
    assert.equal(r.status, 200);
    assert.deepEqual((await r.json()).groups.map((g) => g.tests), [2]);
    const dir = join(t.dataDir, 'problems', String(t.db.prepare('SELECT id FROM problems').get().id), 'tests/sub1');
    assert.equal(readFileSync(join(dir, '1.in'), 'utf8'), 'x');
    assert.equal(readFileSync(join(dir, '2.out'), 'utf8'), 'q');
  } finally { await t.close(); }
});

test('bad zip or failing checker returns 400 and leaves old tests alone', async () => {
  const t = await setup([{ compile: 'error', log: 'checker.cpp:1: error' }]);
  try {
    await t.post('/admin/problems/new', P);
    assert.equal((await upload(t, 'CAP_DOI', zipBody())).status, 200);
    const id = t.db.prepare('SELECT id FROM problems').get().id;
    const before = t.db.prepare('SELECT groups FROM problems').get().groups;
    const bad = await upload(t, 'CAP_DOI', Buffer.from('not a zip'));
    assert.equal(bad.status, 400);
    assert.match((await bad.json()).error, /zip/);
    const chk = await upload(t, 'CAP_DOI', makeZip([['sub9/1.in', 'x'], ['sub9/1.out', 'y'], ['checker.cpp', 'bad']]));
    assert.equal(chk.status, 400);
    const j = await chk.json();
    assert.ok(j.error);
    assert.match(j.log, /error/);
    assert.equal(t.db.prepare('SELECT groups FROM problems').get().groups, before);
    assert.ok(existsSync(join(t.dataDir, 'problems', String(id), 'tests/sub1/1.in')));
    assert.ok(!existsSync(join(t.dataDir, 'problems', String(id), 'tests/sub9')));
    assert.equal((await upload(t, 'NOPE', zipBody())).status, 404);
  } finally { await t.close(); }
});

test('saving points re-scores finished submissions from their stored results', async () => {
  const t = await setup();
  try {
    await t.post('/admin/problems/new', P);
    await upload(t, 'CAP_DOI', zipBody());
    const u = t.db.prepare('SELECT id FROM users').get().id;
    const res = (v2) => JSON.stringify([{ g: 0, t: 1, v: 'AC', time_ms: 1, mem_kb: 1 }, { g: 1, t: 1, v: 'AC', time_ms: 1, mem_kb: 1 }, { g: 2, t: 1, v: v2, time_ms: 1, mem_kb: 1 }]);
    const ins = t.db.prepare("INSERT INTO submissions(user_id,problem_id,lang,source,status,verdict,score,results,created_at) VALUES(?,1,'py3','x','done',?,0,?,0)");
    ins.run(u, 'WA', res('WA'));
    ins.run(u, 'AC', res('AC'));
    ins.run(u, 'CE', '[]');
    await t.post('/admin/problems/CAP_DOI', { ...P, gp_1: '40', gp_2: '60' });
    assert.deepEqual(t.db.prepare('SELECT verdict, score FROM submissions ORDER BY id').all().map((r) => [r.verdict, r.score]), [['WA', 40], ['AC', 100], ['CE', 0]]);
  } finally { await t.close(); }
});

test('rejudge queues every finished submission of that problem', async () => {
  const t = await setup();
  try {
    await t.post('/admin/problems/new', P);
    const u = t.db.prepare("SELECT id FROM users").get().id;
    t.db.prepare("INSERT INTO submissions(user_id,problem_id,lang,source,status,verdict,score,created_at) VALUES(?,1,'py3','x','done','WA',0,0),(?,1,'py3','x','done','AC',100,0)").run(u, u);
    const r = await t.post('/admin/problems/CAP_DOI/rejudge', {});
    assert.equal(r.status, 303);
    assert.match(decodeURIComponent(r.headers.get('location')), /\?msg=Đã đưa 2 bài nộp vào hàng chấm lại/);
    const rows = t.db.prepare('SELECT status, rejudge FROM submissions').all();
    assert.ok(rows.every((x) => x.status === 'queued' && x.rejudge === 1));
    const page = await (await t.req(r.headers.get('location'))).text();
    assert.match(page, /Đã đưa 2 bài nộp/);
  } finally { await t.close(); }
});

test('contest: unknown problem code is named; valid contest stores UTC+7 times', async () => {
  const t = await setup();
  try {
    await t.post('/admin/problems/new', P);
    const C = { name: 'Vòng 1', format: 'icpc', start: '2026-12-05T08:00', duration: '120', invite_code: 'abc', problems: 'CAP_DOI\nzzz' };
    const zero = await t.post('/admin/contests/new', { ...C, problems: 'CAP_DOI' }); // no points yet: could never be solved
    assert.equal(zero.status, 400);
    assert.match(await zero.text(), /CAP_DOI chưa có điểm/);
    await upload(t, 'CAP_DOI', zipBody());
    await t.post('/admin/problems/CAP_DOI', { ...P, gp_1: '40', gp_2: '60' });
    const many = await t.post('/admin/contests/new', { ...C, problems: Array.from({ length: 27 }, (_, i) => `P${i}`).join('\n') });
    assert.equal(many.status, 400);
    assert.match(await many.text(), /tối đa 26 bài/);
    const bad = await t.post('/admin/contests/new', C);
    assert.equal(bad.status, 400);
    assert.match(await bad.text(), /ZZZ/);
    assert.equal(t.db.prepare('SELECT COUNT(*) n FROM contests').get().n, 0);
    const r = await t.post('/admin/contests/new', { ...C, problems: 'cap_doi' });
    assert.equal(r.status, 303);
    const c = t.db.prepare('SELECT * FROM contests').get();
    assert.equal(c.start_at, Date.UTC(2026, 11, 5, 1, 0));
    assert.equal(c.end_at - c.start_at, 120 * 60000);
    assert.equal(c.invite_code, 'abc');
    assert.equal(t.db.prepare('SELECT position FROM contest_problems').get().position, 0);
    assert.match(await (await t.req(`/admin/contests/${c.id}`)).text(), /value="2026-12-05T08:00"/);
    await t.post(`/admin/contests/${c.id}`, { ...C, name: 'Vòng 2', format: 'ioi', problems: 'CAP_DOI' });
    assert.deepEqual({ ...t.db.prepare('SELECT name, format FROM contests').get() }, { name: 'Vòng 2', format: 'ioi' });
  } finally { await t.close(); }
});

test('password reset lets the user log in with the new password', async () => {
  const t = await setup();
  try {
    t.signup('hs1');
    assert.equal((await t.post('/admin/users/hs1/password', { password: '123' })).status, 400);
    assert.equal((await t.post('/admin/users/hs1/password', { password: 'newpass1' })).status, 303);
    const login = (password) => fetch(t.url + '/login', { method: 'POST', body: form({ username: 'hs1', password }), headers: FORM, redirect: 'manual' });
    assert.equal((await login('newpass1')).status, 303);
    assert.equal((await login('secret1')).status, 200);
    assert.equal((await t.post('/admin/users/ghost/password', { password: 'newpass1' })).status, 404);
    assert.match(await (await t.req('/admin/users?q=hs')).text(), /hs1/);
  } finally { await t.close(); }
});

test('image upload: validates name, serves with safe headers, respects problem access', async () => {
  const t = await setup();
  try {
    await t.post('/admin/problems/new', { ...P, public: '' });
    const up = (name, body = 'img') => t.req(`/admin/problems/CAP_DOI/files?name=${encodeURIComponent(name)}`, { method: 'POST', body });
    assert.equal((await up('../x.png')).status, 400);
    assert.equal((await up('a b.png')).status, 400);
    assert.equal((await up('x.exe')).status, 400);
    const r = await up('fig.svg', '<svg/>');
    assert.deepEqual(await r.json(), { url: '/files/CAP_DOI/fig.svg' });
    const got = await t.req('/files/CAP_DOI/fig.svg');
    assert.equal(got.status, 200);
    assert.equal(got.headers.get('content-type'), 'image/svg+xml');
    assert.equal(got.headers.get('content-security-policy'), 'sandbox');
    assert.equal(got.headers.get('x-content-type-options'), 'nosniff');
    assert.equal((await t.req('/files/CAP_DOI/fig.svg', { as: t.signup('student') })).status, 404);
    assert.equal((await t.req('/files/CAP_DOI/..%2Fchecker')).status, 404);
  } finally { await t.close(); }
});

test('problem form has one statement editor; saving keeps other fields', async () => {
  const t = await setup();
  try {
    await t.post('/admin/problems/new', P);
    const page = await (await t.req('/admin/problems/CAP_DOI')).text();
    assert.equal(page.match(/<textarea[^>]*name="legend"/g)?.length, 1);
    assert.equal(page.match(/<textarea/g).length, 1);
    assert.doesNotMatch(page, /name="(input|output|notes)"/);
    t.db.prepare("UPDATE problems SET input='cũ' WHERE code='CAP_DOI'").run();
    assert.equal((await t.post('/admin/problems/CAP_DOI', { title: 'Cặp đôi', legend: '## Dữ liệu vào\n\nn', time_ms: '2000', memory_mb: '128', public: 'on' })).status, 303);
    const row = t.db.prepare('SELECT * FROM problems').get();
    assert.deepEqual([row.title, row.legend, row.time_ms, row.memory_mb, row.public, row.input], ['Cặp đôi', '## Dữ liệu vào\n\nn', 2000, 128, 1, 'cũ']);
  } finally { await t.close(); }
});

test('upload: empty sub2/ folder is skipped with a warning, labels follow folder numbers', async () => {
  const t = await setup();
  try {
    await t.post('/admin/problems/new', P);
    const r = await upload(t, 'CAP_DOI', makeZip([['sub1/', ''], ['sub2/', ''], ['sub3/', ''], ['README.txt', 'hi'], ['sub1/1.in', '1'], ['sub1/1.out', '1'], ['sub3/8.in', '2'], ['sub3/8.out', '2']]));
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.deepEqual(j.groups.map((g) => [g.dir, g.label]), [['sub1', 'Subtask 1'], ['sub3', 'Subtask 3']]);
    assert.deepEqual(j.warnings, ['Thư mục sub2 không có test nào nên bị bỏ qua']);
    // admin.js reloads with the warning in ?warn=; it shows escaped in the tests section
    const page = await (await t.req('/admin/problems/CAP_DOI?warn=' + encodeURIComponent('Thư mục <b> không có test nào nên bị bỏ qua'))).text();
    assert.match(page.split('id="h-tests"')[1], /Thư mục &lt;b&gt; không có test nào/);
  } finally { await t.close(); }
});

test('preview renders markdown', async () => {
  const t = await setup();
  try {
    const r = await t.post('/admin/preview', { text: '**đậm** <i>' });
    assert.match(await r.text(), /<strong>đậm<\/strong> &lt;i&gt;/);
  } finally { await t.close(); }
});

// A problem worth 100, a running contest with alice and bob, and finished submissions.
async function withSubs() {
  const t = await setup();
  const { db } = t;
  const G = JSON.stringify([{ dir: 'sub1', label: 'Subtask 1', points: 100, note: '', tests: 1, sample: false }]);
  const prob = (code, title = `Bài ${code}`) => Number(db.prepare('INSERT INTO problems(code,title,public,groups,created_at) VALUES(?,?,1,?,0)').run(code, title, G).lastInsertRowid);
  const uid = (name) => Number(db.prepare('SELECT id FROM users WHERE username=?').get(name).id);
  const alice = t.signup('alice'), bob = t.signup('bob');
  const A = prob('AAA'), B = prob('BBB');
  const cid = Number(db.prepare("INSERT INTO contests(name,format,start_at,end_at,created_at) VALUES('Vòng 1','ioi',0,?,0)").run(Date.now() + 3600000).lastInsertRowid);
  db.prepare('INSERT INTO contest_problems(contest_id,problem_id,position) VALUES(?,?,0),(?,?,1)').run(cid, A, cid, B);
  db.prepare('INSERT INTO participants(contest_id,user_id,joined_at) VALUES(?,?,0),(?,?,0)').run(cid, uid('alice'), cid, uid('bob'));
  const sub = (user, problem, o = {}) => Number(db.prepare(`INSERT INTO submissions(user_id,problem_id,contest_id,lang,source,status,verdict,score,results,created_at)
    VALUES(?,?,?,'py3','x',?,?,?,?,0)`).run(uid(user), problem, o.contest ?? null, o.status ?? 'done', o.verdict ?? 'AC', o.score ?? 100, o.results ?? '[{"g":0,"t":1,"v":"AC"}]').lastInsertRowid);
  const row = (id) => db.prepare('SELECT * FROM submissions WHERE id=?').get(id);
  const board = () => Object.fromEntries(contestBoard(db, db.prepare('SELECT * FROM contests WHERE id=?').get(cid), Date.now()).rows.map((r) => [r.user.username, r.total]));
  return { ...t, alice, bob, A, B, cid, sub, row, board };
}
const ids = (page) => [...page.matchAll(/href="\/submissions\/(\d+)"/g)].map((m) => +m[1]);

test('non-setters get 403 on every admin list and submission action', async () => {
  const t = await withSubs();
  try {
    const id = t.sub('alice', t.A);
    for (const path of ['/admin/problems', '/admin/contests', '/admin/users', '/admin/submissions']) {
      assert.equal((await t.req(path, { as: t.alice })).status, 403, path);
      assert.equal((await t.req(path)).status, 200, path);
    }
    for (const path of [`/admin/submissions/${id}/rejudge`, `/admin/submissions/${id}/delete`, `/admin/submissions/${id}/uncontest`, '/admin/submissions/rejudge']) {
      assert.equal((await t.post(path, {}, t.alice)).status, 403, path);
      assert.equal((await t.req(path, { method: 'POST', headers: { origin: 'http://evil.example' } })).status, 403, path);
    }
    assert.equal(t.row(id).status, 'done');
  } finally { await t.close(); }
});

test('admin submissions: filters by problem, user, contest and verdict, newest first', async () => {
  const t = await withSubs();
  try {
    const a1 = t.sub('alice', t.A), b1 = t.sub('bob', t.A, { verdict: 'WA', score: 0 }), a2 = t.sub('alice', t.B, { contest: t.cid }), b2 = t.sub('bob', t.B, { contest: t.cid, verdict: 'TLE', score: 0 });
    const page = async (q) => ids(await (await t.req(`/admin/submissions${q}`)).text());
    assert.deepEqual(await page(''), [b2, a2, b1, a1]);
    assert.deepEqual(await page('?problem=aaa'), [b1, a1]);
    assert.deepEqual(await page('?user=ALICE'), [a2, a1]);
    assert.deepEqual(await page(`?contest=${t.cid}`), [b2, a2]);
    assert.deepEqual(await page('?verdict=TLE'), [b2]);
    assert.deepEqual(await page('?problem=BBB&user=bob'), [b2]);
    assert.deepEqual(await page('?problem=NOPE'), []);
    assert.deepEqual(await page('?verdict=<x>&contest=1 OR 1'), [b2, a2, b1, a1]); // bad values are ignored
  } finally { await t.close(); }
});

test('rejudge one submission: queued, rejudge=1, results cleared; refused while not finished', async () => {
  const t = await withSubs();
  try {
    const id = t.sub('alice', t.A, { verdict: 'WA', score: 0 }), other = t.sub('bob', t.A), q = t.sub('bob', t.B, { status: 'queued', verdict: null, score: null });
    const r = await t.post(`/admin/submissions/${id}/rejudge?problem=AAA&page=2`, {});
    assert.equal(r.status, 303);
    assert.match(decodeURIComponent(r.headers.get('location')), /^\/admin\/submissions\?problem=AAA&page=2&msg=Đã đưa bài nộp #\d+ vào hàng chấm lại$/);
    assert.deepEqual({ ...t.row(id), source: 0 }, { ...t.row(id), source: 0, status: 'queued', rejudge: 1, verdict: null, score: null, results: '[]' });
    assert.equal(t.row(other).status, 'done');
    const busy = await t.post(`/admin/submissions/${q}/rejudge`, {});
    assert.match(decodeURIComponent(busy.headers.get('location')), /err=.*đang chờ hoặc đang chấm/);
    assert.equal(t.row(q).rejudge, 0);
    assert.equal((await t.post('/admin/submissions/999/rejudge', {})).status, 404);
  } finally { await t.close(); }
});

test('delete a submission: the row and its scoreboard points are gone; a judging row is refused', async () => {
  const t = await withSubs();
  try {
    const id = t.sub('alice', t.A, { contest: t.cid }), keep = t.sub('bob', t.A, { contest: t.cid });
    assert.deepEqual(t.board(), { alice: 100, bob: 100 });
    const page = await (await t.req('/admin/submissions')).text();
    assert.match(page, new RegExp(`formaction="/admin/submissions/${id}/delete[^"]*" data-confirm="Xoá bài nộp #${id}`));
    const r = await t.post(`/admin/submissions/${id}/delete`, {});
    assert.equal(r.status, 303);
    assert.match(decodeURIComponent(r.headers.get('location')), /msg=Đã xoá bài nộp/);
    assert.equal(t.row(id), undefined);
    assert.deepEqual(t.board(), { alice: 0, bob: 100 });
    // the worker still writes to a judging row by id; deleting it could let a new submission reuse that id
    t.db.prepare("UPDATE submissions SET status='judging' WHERE id=?").run(keep);
    const busy = await t.post(`/admin/submissions/${keep}/delete`, {});
    assert.match(decodeURIComponent(busy.headers.get('location')), /err=.*đang được chấm/);
    assert.ok(t.row(keep));
  } finally { await t.close(); }
});

test('"Bỏ khỏi contest" turns a contest submission into practice and off the scoreboard', async () => {
  const t = await withSubs();
  try {
    const id = t.sub('alice', t.A, { contest: t.cid }), practice = t.sub('bob', t.A);
    assert.deepEqual(t.board(), { alice: 100, bob: 0 });
    const page = await (await t.req('/admin/submissions')).text();
    assert.equal(page.match(/\/uncontest/g)?.length, 1); // only rows that belong to a contest offer it
    const r = await t.post(`/admin/submissions/${id}/uncontest`, {});
    assert.equal(r.status, 303);
    assert.equal(t.row(id).contest_id, null);
    assert.equal(t.row(id).status, 'done');
    assert.deepEqual(t.board(), { alice: 0, bob: 0 });
    assert.match(decodeURIComponent((await t.post(`/admin/submissions/${practice}/uncontest`, {})).headers.get('location')), /err=.*không thuộc contest/);
  } finally { await t.close(); }
});

test('bulk rejudge by filter: the confirm shows the count, only matching finished rows are queued', async () => {
  const t = await withSubs();
  try {
    const a = t.sub('alice', t.A), b = t.sub('bob', t.A, { verdict: 'WA', score: 0 }), c = t.sub('bob', t.B), d = t.sub('alice', t.A, { status: 'queued', verdict: null, score: null });
    const page = await (await t.req('/admin/submissions?problem=AAA')).text();
    assert.match(page, /action="\/admin\/submissions\/rejudge\?problem=AAA" data-confirm="Chấm lại 2 bài nộp/);
    const r = await t.post('/admin/submissions/rejudge?problem=AAA', {});
    assert.match(decodeURIComponent(r.headers.get('location')), /^\/admin\/submissions\?problem=AAA&msg=Đã đưa 2 bài nộp vào hàng chấm lại$/);
    assert.deepEqual([a, b, c, d].map((id) => [t.row(id).status, t.row(id).rejudge]), [['queued', 1], ['queued', 1], ['done', 0], ['queued', 0]]);
  } finally { await t.close(); }
});

test('admin lists: search ignores case and diacritics; 50 per page, newest first', async () => {
  const t = await setup();
  try {
    const ins = t.db.prepare('INSERT INTO problems(code,title,created_at) VALUES(?,?,0)');
    for (let i = 1; i <= 51; i++) ins.run(`P${String(i).padStart(2, '0')}`, i === 7 ? 'Cặp Đôi <b>' : `Bài ${i}`);
    const codes = (page) => [...page.matchAll(/<td class="pcode"><a href="\/admin\/problems\/(\w+)"/g)].map((m) => m[1]);
    const p1 = await (await t.req('/admin/problems')).text();
    assert.equal(codes(p1).length, 50);
    assert.equal(codes(p1)[0], 'P51');
    assert.match(p1, /href="\/admin\/problems\?page=2"/);
    assert.deepEqual(codes(await (await t.req('/admin/problems?page=2')).text()), ['P01']);
    const found = await (await t.req('/admin/problems?q=cap%20doi')).text();
    assert.deepEqual(codes(found), ['P07']);
    assert.match(found, /Cặp Đôi &lt;b&gt;/);
    assert.match(found, /value="cap doi"/);
    assert.deepEqual(codes(await (await t.req('/admin/problems?q=p51')).text()), ['P51']);
    t.signup('nguyen_van_a');
    t.db.prepare("UPDATE users SET name='Nguyễn Văn A' WHERE username='nguyen_van_a'").run();
    assert.match(await (await t.req('/admin/users?q=van%20a')).text(), /nguyen_van_a/);
    t.db.prepare("INSERT INTO contests(name,format,start_at,end_at,created_at) VALUES('Vòng loại','icpc',0,1,0)").run();
    assert.match(await (await t.req('/admin/contests?q=vong')).text(), /Vòng loại/);
    assert.doesNotMatch(await (await t.req('/admin/contests?q=chung')).text(), /Vòng loại/);
    const home = await (await t.req('/admin')).text();
    assert.match(home, /href="\/admin\/submissions"/);
    assert.match(home, /51/);
  } finally { await t.close(); }
});

test('contest form: the problem picker gets every problem, the textarea keeps the chosen order', async () => {
  const t = await withSubs();
  try {
    const page = await (await t.req(`/admin/contests/${t.cid}`)).text();
    assert.match(page, /<textarea[^>]*name="problems"[^>]*>AAA\nBBB<\/textarea>/);
    const data = JSON.parse(page.match(/data-picker="([^"]*)"/)[1].replaceAll('&quot;', '"').replaceAll('&amp;', '&'));
    assert.deepEqual(data.map((p) => [p.code, p.pts]), [['AAA', 100], ['BBB', 100]]);
    assert.match(page, /src="\/public\/js\/admin.js"/);
    const r = await t.post(`/admin/contests/${t.cid}`, { name: 'Vòng 1', format: 'ioi', start: '2026-12-05T08:00', duration: '60', problems: 'BBB\nAAA' });
    assert.equal(r.status, 303);
    assert.equal(r.headers.get('location'), '/admin/contests?msg=' + encodeURIComponent('Đã lưu contest'));
    assert.match(await (await t.req(`/admin/contests/${t.cid}`)).text(), />BBB\nAAA<\/textarea>/);
  } finally { await t.close(); }
});
