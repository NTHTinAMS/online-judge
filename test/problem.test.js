import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, makeZip } from './helpers.js';
import { renderNetwork } from '../src/views/network.js';
import { writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const H = 3600000;
const GROUPS = [
  { dir: 'sample', label: 'Ví dụ', points: 0, note: '', tests: 1, sample: true },
  { dir: 'sub1', label: 'Subtask 1', points: 40, note: 'n nhỏ', tests: 2, sample: false },
  { dir: 'sub2', label: 'Subtask 2', points: 60, note: '', tests: 4, sample: false },
];
const r = (g, t, v) => ({ g, t, v, time_ms: 5, mem_kb: 900 });
// the <li> for group g, test t (1-based) inside the rendered network
const stopOf = (out, g, t) => String(out).split('<ol')[g + 1].split('<li')[t];

test('renderNetwork: a per-test group keeps going after a failure and shows partial points', () => {
  const F = [{ dir: 'all', label: 'Các test', points: 100, note: '', tests: 3, sample: false, batch: false }];
  const done = { id: 7, status: 'done', verdict: 'WA', score: 66.67, results: JSON.stringify([r(0, 1, 'WA'), r(0, 2, 'AC'), r(0, 3, 'AC')]) };
  const out = String(renderNetwork(F, done, { variant: 'panel' }));
  assert.match(stopOf(out, 0, 1), /class="stop wa/);
  assert.match(stopOf(out, 0, 2), /class="stop ac/);
  assert.match(stopOf(out, 0, 3), /class="stop ac/);
  assert.doesNotMatch(out, /stop skip/);
  assert.match(out, /66\.67 \/ 100/);
  const judging = { id: 8, status: 'judging', results: JSON.stringify([r(0, 1, 'WA')]) };
  assert.match(stopOf(String(renderNetwork(F, judging, { variant: 'panel' })), 0, 2), /class="stop run/);
});

test('renderNetwork: TLE at sub2 test 2, skips after it, judging marks the next stop run', () => {
  const done = { id: 7, status: 'done', verdict: 'TLE', score: 40,
    results: JSON.stringify([r(0, 1, 'AC'), r(1, 1, 'AC'), r(1, 2, 'AC'), r(2, 1, 'AC'), r(2, 2, 'TLE'), r(2, 3, 'SK'), r(2, 4, 'SK')]) };
  const out = String(renderNetwork(GROUPS, done, { variant: 'panel' }));
  assert.match(stopOf(out, 2, 2), /class="stop tle/);
  assert.match(stopOf(out, 2, 2), /Test 2: quá thời gian/);
  assert.match(stopOf(out, 2, 3), /class="stop skip/);
  assert.match(stopOf(out, 2, 4), /class="stop skip/);
  assert.match(out.split('<div class="branch')[3], /^ fail/);
  assert.match(out.split('<div class="branch')[2], /^ ok/);

  const judging = { id: 8, status: 'judging', results: JSON.stringify([r(0, 1, 'AC'), r(1, 1, 'AC')]) };
  const j = String(renderNetwork(GROUPS, judging, { variant: 'panel' }));
  assert.match(stopOf(j, 1, 2), /class="stop run/);
  assert.match(stopOf(j, 1, 1), /landed/);
  assert.match(stopOf(j, 2, 1), /class="stop wait/);
  assert.match(j.split('<div class="branch')[2], /^ live/);

  const ce = { id: 9, status: 'done', verdict: 'CE', score: 0, results: '[]' };
  assert.doesNotMatch(String(renderNetwork(GROUPS, ce, { variant: 'panel' })), /stop (ac|run|skip|tle)/);
  assert.doesNotMatch(String(renderNetwork(GROUPS, null, { variant: 'panel' })), /stop (ac|run|skip|tle)/);
});

const ZIP = makeZip([['sample/1.in', '5 6\n1 5 2 4 3\n'], ['sample/1.out', '6\n'], ['sub1/1.in', '1'], ['sub1/1.out', '1'], ['sub2/1.in', '2'], ['sub2/1.out', '2']]);

async function setup(opts) {
  const s = await startTestServer(opts);
  const teacher = s.signup('teacher', { setter: true });
  const alice = s.signup('alice');
  const bob = s.signup('bob');
  const req = (path, { as, method = 'GET', body, headers = {} } = {}) =>
    fetch(s.url + path, { method, body, headers: { ...(as ? { cookie: as } : {}), ...headers }, redirect: 'manual' });
  const submit = (code, o, as) => req(`/problems/${code}/submit`, { as, method: 'POST', body: JSON.stringify(o), headers: { 'content-type': 'application/json' } });
  const addProblem = async (code, title, pub = 1) => {
    s.db.prepare('INSERT INTO problems(code,title,legend,public,created_at) VALUES(?,?,?,?,0)').run(code, title, 'Đếm số cặp.', pub);
    const up = await req(`/admin/problems/${code}/tests`, { as: teacher, method: 'POST', body: ZIP, headers: { 'content-type': 'application/zip' } });
    assert.equal(up.status, 200);
    const groups = JSON.parse(s.db.prepare('SELECT groups FROM problems WHERE code=?').get(code).groups);
    groups[1].points = 40; groups[2].points = 60; groups[1].note = 'n ≤ 1000';
    s.db.prepare('UPDATE problems SET groups=? WHERE code=?').run(JSON.stringify(groups), code);
    return Number(s.db.prepare('SELECT id FROM problems WHERE code=?').get(code).id);
  };
  const uid = (name) => Number(s.db.prepare('SELECT id FROM users WHERE username=?').get(name).id);
  return { ...s, teacher, alice, bob, req, submit, addProblem, uid };
}

test('list hides non-public problems from students, shows them to setters; search and escaping', async () => {
  const t = await setup();
  try {
    await t.addProblem('OPEN', 'Bài mở <script>x</script>');
    await t.addProblem('HIDDEN', 'Bài ẩn', 0);
    const student = await (await t.req('/problems', { as: t.alice })).text();
    assert.match(student, /OPEN/);
    assert.doesNotMatch(student, /HIDDEN/);
    assert.doesNotMatch(student, /<script>x/);
    assert.match(student, /&lt;script&gt;x/);
    assert.match(await (await t.req('/problems', { as: t.teacher })).text(), /HIDDEN/);
    assert.match(await (await t.req('/problems')).text(), /OPEN/);
    const q = await (await t.req('/problems?q=' + encodeURIComponent('bai mo'), { as: t.teacher })).text();
    assert.match(q, /OPEN/);
    assert.doesNotMatch(q, /HIDDEN/);
    assert.match(await (await t.req('/problems?q=zzz')).text(), /Không có bài nào khớp/);
  } finally { await t.close(); }
});

test('problem page: samples from the zip, subtasks with points, escaped title, 404 when not viewable', async () => {
  const t = await setup();
  try {
    await t.addProblem('CAPDOI', '<script>alert(1)</script>');
    await t.addProblem('SECRET', 'Bí mật', 0);
    const res = await t.req('/problems/CAPDOI', { as: t.alice });
    assert.equal(res.status, 200);
    const page = await res.text();
    assert.match(page, /5 6\n1 5 2 4 3/);
    assert.match(page, /Subtask 1/);
    assert.match(page, /40 điểm/);
    assert.match(page, /n ≤ 1000/);
    assert.doesNotMatch(page, /<script>alert/);
    assert.match(page, /&lt;script&gt;alert/);
    assert.match(page, /<textarea/);
    assert.match(page, /<pre class="ed-hl" aria-hidden="true">/);
    assert.match(page, /<div class="split" role="separator" aria-orientation="vertical"[^>]* tabindex="0" aria-label="Kéo để đổi độ rộng"/);
    assert.match(page, /class="ed-grip" role="separator" aria-orientation="horizontal"/);
    assert.equal((await t.req('/problems/SECRET', { as: t.alice })).status, 404);
    assert.equal((await t.req('/problems/NOPE', { as: t.alice })).status, 404);
    assert.equal((await t.req('/problems/SECRET', { as: t.teacher })).status, 200);
  } finally { await t.close(); }
});

test('problem page renders the single statement: headings, fenced block, link; old columns are not shown', async () => {
  const t = await setup();
  try {
    await t.addProblem('MD', 'Md');
    t.db.prepare("UPDATE problems SET legend=?, input='CỘT CŨ' WHERE code='MD'").run('Đề.\r\n\r\n## Dữ liệu vào\r\n```\r\n5 3\r\n<b>\r\n```\r\n[nguồn](https://e.com)');
    const page = await (await t.req('/problems/MD', { as: t.alice })).text();
    assert.match(page, /<h2>Dữ liệu vào<\/h2><pre class="block">5 3\n&lt;b&gt;<\/pre>/);
    assert.match(page, /<a href="https:\/\/e.com" rel="noopener">nguồn<\/a>/);
    assert.doesNotMatch(page, /CỘT CŨ/);
  } finally { await t.close(); }
});

test('logged-out problem page is read-only with a login link', async () => {
  const t = await setup();
  try {
    await t.addProblem('CAPDOI', 'Cặp đôi');
    const page = await (await t.req('/problems/CAPDOI')).text();
    assert.match(page, /Đăng nhập để nộp/);
    assert.match(page, /href="\/login\?next=%2Fproblems%2FCAPDOI"/);
    assert.doesNotMatch(page, /<textarea(?![^>]*disabled)/);
    assert.doesNotMatch(page, /role="separator"/);
  } finally { await t.close(); }
});

test('submit: queued row, one pending at a time, size and language checks', async () => {
  const t = await setup();
  try {
    const pid = await t.addProblem('CAPDOI', 'Cặp đôi');
    assert.equal((await t.submit('CAPDOI', { lang: 'cpp17', source: 'int main(){}' })).status, 401);
    const big = await t.submit('CAPDOI', { lang: 'cpp17', source: 'x'.repeat(64 * 1024 + 1) }, t.alice);
    assert.equal(big.status, 400);
    assert.match((await big.json()).error, /64 KB/);
    assert.equal((await t.submit('CAPDOI', { lang: 'java', source: 'x' }, t.alice)).status, 400);
    assert.equal((await t.submit('CAPDOI', { lang: 'constructor', source: 'x' }, t.alice)).status, 400);
    assert.equal((await t.submit('CAPDOI', { lang: 'py3', source: '  \n' }, t.alice)).status, 400);
    assert.equal((await t.req('/problems/CAPDOI/submit', { as: t.alice, method: 'POST', body: 'null' })).status, 400);

    const ok = await t.submit('CAPDOI', { lang: 'py3', source: 'print(6)', contest_id: 99 }, t.alice);
    assert.equal(ok.status, 200);
    const { id } = await ok.json();
    const row = t.db.prepare('SELECT * FROM submissions WHERE id=?').get(id);
    assert.equal(row.status, 'queued');
    assert.equal(row.problem_id, pid);
    assert.equal(row.contest_id, null);
    assert.equal(row.source, 'print(6)');

    const again = await t.submit('CAPDOI', { lang: 'py3', source: 'print(7)' }, t.alice);
    assert.equal(again.status, 400);
    assert.equal((await again.json()).error, 'Bài trước của bạn vẫn đang chấm');
    assert.equal(t.db.prepare('SELECT COUNT(*) n FROM submissions').get().n, 1);
  } finally { await t.close(); }
});

test('contest: submit inside a running joined contest is tagged; contest page; panel hidden from others', async () => {
  const t = await setup();
  try {
    await t.addProblem('FIRST', 'Bài đầu');
    const pid = await t.addProblem('CAPDOI', 'Cặp đôi', 0);
    const now = Date.now();
    const cid = Number(t.db.prepare("INSERT INTO contests(name,format,start_at,end_at,created_at) VALUES('Giữa kỳ','icpc',?,?,0)").run(now - H, now + H).lastInsertRowid);
    t.db.prepare('INSERT INTO contest_problems VALUES(?,?,0),(?,?,1)').run(cid, Number(t.db.prepare("SELECT id FROM problems WHERE code='FIRST'").get().id), cid, pid);
    t.db.prepare('INSERT INTO participants VALUES(?,?,0),(?,?,0)').run(cid, t.uid('alice'), cid, t.uid('bob'));

    const { id } = await (await t.submit('CAPDOI', { lang: 'cpp20', source: 'int main(){}' }, t.alice)).json();
    assert.equal(t.db.prepare('SELECT contest_id FROM submissions WHERE id=?').get(id).contest_id, cid);

    const page = await t.req(`/contests/${cid}/problem/B`, { as: t.alice });
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /B\. <\/span>Cặp đôi/);
    assert.match(html, /Giữa kỳ<\/a> \/ Bài B/);
    assert.match(html, /class="contest"/);
    assert.equal((await t.req(`/contests/${cid}/problem/C`, { as: t.alice })).status, 404);
    assert.equal((await t.req(`/contests/${cid}/problem/B`, { as: t.signup('carol') })).status, 404);

    const mine = await t.req(`/submissions/${id}/panel`, { as: t.alice });
    assert.equal(mine.status, 200);
    assert.equal(mine.headers.get('x-status'), 'queued');
    assert.match(await mine.text(), /lần nộp #/);
    assert.equal((await t.req(`/submissions/${id}/panel`, { as: t.bob })).status, 404);
    assert.equal((await t.req(`/submissions/${id}/panel`)).status, 404);

    t.db.prepare('UPDATE contests SET start_at=?, end_at=? WHERE id=?').run(now + H, now + 2 * H, cid);
    assert.equal((await t.req(`/contests/${cid}/problem/B`, { as: t.alice })).status, 404);
  } finally { await t.close(); }
});

test('sample output and the prefilled latest source are escaped', async () => {
  const t = await setup();
  try {
    const pid = await t.addProblem('CAPDOI', 'Cặp đôi');
    writeFileSync(join(t.dataDir, 'problems', String(pid), 'tests', 'sample', '1.out'), '<script>bad()</script>');
    await t.submit('CAPDOI', { lang: 'cpp17', source: '</textarea><script>bad()</script>' }, t.alice);
    const page = await (await t.req('/problems/CAPDOI', { as: t.alice })).text();
    assert.doesNotMatch(page, /<script>bad/);
    assert.match(page, /&lt;script&gt;bad\(\)&lt;\/script&gt;/);
    assert.match(page, /&lt;\/textarea&gt;&lt;script&gt;/);
  } finally { await t.close(); }
});

test('run: checks like submit, runs given tests as one per-test sample group, stores nothing', async () => {
  let job, tests;
  const spawnRunner = async function* (a) {
    job = JSON.parse(readFileSync(join(a.jobDir, 'job.json'), 'utf8'));
    tests = [1, 2].map((n) => readFileSync(join(a.problemDir, 'tests', 'run', `${n}.in`), 'utf8') + '|' + readFileSync(join(a.problemDir, 'tests', 'run', `${n}.out`), 'utf8'));
    yield { compile: 'ok' };
    yield { g: 0, t: 1, v: 'AC', time_ms: 3, mem_kb: 1, note: '' };
    yield { g: 0, t: 2, v: 'WA', time_ms: 4, mem_kb: 1, note: '', out: 'hi\n' };
    yield { done: true };
  };
  const t = await setup({ spawnRunner });
  try {
    await t.addProblem('CAPDOI', 'Cặp đôi');
    const run = (o, as = t.alice) => t.req('/problems/CAPDOI/run', { as, method: 'POST', body: JSON.stringify(o), headers: { 'content-type': 'application/json' } });
    const good = { lang: 'py3', source: 'print(input())', tests: [{ in: '1\n', out: '1\n' }, { in: 'hi\n' }] };
    assert.equal((await run(good, null)).status, 401);
    assert.equal((await run({ ...good, lang: 'java' })).status, 400);
    assert.equal((await run({ ...good, tests: [] })).status, 400);
    assert.equal((await run({ ...good, tests: Array(11).fill({ in: '' }) })).status, 400);
    assert.equal((await run({ ...good, tests: [{ in: 5 }] })).status, 400);
    const ok = await run(good);
    assert.equal(ok.status, 200);
    const j = await ok.json();
    assert.deepEqual(j.results.map((x) => x.v), ['AC', 'WA']);
    assert.equal(j.results[1].out, 'hi\n');
    assert.deepEqual(job.groups, [{ dir: 'run', tests: 2, sample: true, batch: false }]);
    assert.equal(job.checker, false);
    assert.deepEqual(tests, ['1\n|1\n', 'hi\n|']);
    assert.equal(t.db.prepare('SELECT COUNT(*) n FROM submissions').get().n, 0);
    assert.match(await (await t.req('/problems/CAPDOI', { as: t.alice })).text(), /id="run-samples"/);
  } finally { await t.close(); }
});
