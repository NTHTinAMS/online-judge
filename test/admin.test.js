import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { startTestServer, makeZip } from './helpers.js';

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
    assert.match(await (await t.req('/admin?q=hs')).text(), /hs1/);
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
