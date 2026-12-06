import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startTestServer } from './helpers.js';

const H = 3600000;
const GROUPS = [
  { dir: 'sample', label: 'Ví dụ', points: 0, note: '', tests: 2, sample: true },
  { dir: 'sub1', label: 'Subtask 1', points: 40, note: '', tests: 2, sample: false },
  { dir: 'sub2', label: 'Subtask 2', points: 60, note: '', tests: 4, sample: false },
];
const r = (g, t, v, extra = {}) => ({ g, t, v, time_ms: 12, mem_kb: 3400, ...extra });

async function setup() {
  const s = await startTestServer();
  const alice = s.signup('alice'), bob = s.signup('bob'), teacher = s.signup('teacher', { setter: true });
  const uid = (name) => Number(s.db.prepare('SELECT id FROM users WHERE username=?').get(name).id);
  const req = (path, as) => fetch(s.url + path, { headers: as ? { cookie: as } : {}, redirect: 'manual' });
  const page = async (path, as) => { const res = await req(path, as); return { status: res.status, text: await res.text(), res }; };
  const addProblem = (code, pub = 1) => {
    const id = Number(s.db.prepare('INSERT INTO problems(code,title,public,groups,created_at) VALUES(?,?,?,?,0)').run(code, `Bài ${code}`, pub, JSON.stringify(GROUPS)).lastInsertRowid);
    const files = { 'sample/1': ['3 0\n-1 1 2\n', '1\n'], 'sample/2': ['\n\nLEADIN\n', 'EXPECTED_A\nEXPECTED_B\n'], 'sub1/1': ['HIDDENIN', 'HIDDENOUT'] };
    for (const [f, [i, o]] of Object.entries(files)) {
      const dir = join(s.dataDir, 'problems', String(id), 'tests', f.split('/')[0]);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, f.split('/')[1] + '.in'), i);
      writeFileSync(join(dir, f.split('/')[1] + '.out'), o);
    }
    return id;
  };
  const addSub = (user, problemId, o = {}) => Number(s.db.prepare(`INSERT INTO submissions(user_id,problem_id,contest_id,lang,source,status,verdict,score,time_ms,memory_kb,results,compile_log,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(uid(user), problemId, o.contest ?? null, o.lang ?? 'cpp17', o.source ?? 'int main(){}', o.status ?? 'done', o.verdict ?? 'AC',
    o.score ?? 100, 12, 3400, JSON.stringify(o.results ?? []), o.log ?? null, o.at ?? Date.now()).lastInsertRowid);
  return { ...s, alice, bob, teacher, uid, req, page, addProblem, addSub };
}

test('submission page: author sees escaped source, others see the verdict only', async () => {
  const t = await setup();
  try {
    const pid = t.addProblem('CAPDOI');
    const id = t.addSub('alice', pid, { source: 'int main(){} // </pre><script>bad()</script> SECRETSRC' });
    const mine = await t.page(`/submissions/${id}`, t.alice);
    assert.equal(mine.status, 200);
    assert.match(mine.text, /<title>Bài nộp #\d+ · Chấm<\/title>/);
    assert.match(mine.text, /SECRETSRC/);
    assert.doesNotMatch(mine.text, /<script>bad/);
    assert.match(mine.text, /&lt;\/pre&gt;&lt;script&gt;bad\(\)/);
    assert.match(mine.text, /100<small> \/ 100/);

    const other = await t.page(`/submissions/${id}`, t.bob);
    assert.equal(other.status, 200);
    assert.match(other.text, /Chấp nhận/);
    assert.doesNotMatch(other.text, /SECRETSRC/);
    assert.match(other.text, /Mã nguồn chỉ hiển thị với người nộp và giáo viên/);
    assert.doesNotMatch(await (await t.req(`/submissions/${id}`)).text(), /SECRETSRC/);
    assert.doesNotMatch((await t.page(`/submissions/${id}/body`, t.bob)).text, /SECRETSRC/);
    const teacher = (await t.page(`/submissions/${id}`, t.teacher)).text; // setters review every student's code
    assert.match(teacher, /SECRETSRC/);
    assert.match(teacher, /&lt;\/pre&gt;&lt;script&gt;bad\(\)/);
    assert.match(teacher, /Chỉ người nộp và giáo viên xem được mã này/);
    assert.equal((await t.req('/submissions/999')).status, 404);
    assert.equal((await t.req('/submissions/abc')).status, 404);
  } finally { await t.close(); }
});

test('failing sample shows input, expected and your output; failing hidden test shows no data', async () => {
  const t = await setup();
  try {
    const pid = t.addProblem('CAPDOI');
    const id = t.addSub('alice', pid, { verdict: 'WA', score: 0, results: [
      r(0, 1, 'AC'), r(0, 2, 'WA', { out: 'EXPECTED_A\nMYWRONG\n' }),
      r(1, 1, 'WA', { out: 'LEAKMARK', note: 'LEAKNOTE' }), r(1, 2, 'SK'),
      r(2, 1, 'AC'), r(2, 2, 'AC'), r(2, 3, 'AC'), r(2, 4, 'AC')] });
    const { text } = await t.page(`/submissions/${id}`, t.alice);
    assert.match(text, /<pre>\n\n\nLEADIN/, 'leading blank lines of the sample input survive');
    assert.match(text, /EXPECTED_A\n<ins>EXPECTED_B<\/ins>/);
    assert.match(text, /EXPECTED_A\n<del>MYWRONG<\/del>/);
    assert.doesNotMatch(text, /HIDDENIN|HIDDENOUT|LEAKMARK|LEAKNOTE/);
    assert.equal((text.match(/class="diff"/g) ?? []).length, 1);
    // others see the verdict rows, never the diff
    assert.doesNotMatch((await t.page(`/submissions/${id}`, t.bob)).text, /MYWRONG/);
  } finally { await t.close(); }
});

test('skipped tests collapse into one note; judging marks the next test running', async () => {
  const t = await setup();
  try {
    const pid = t.addProblem('CAPDOI');
    const id = t.addSub('alice', pid, { verdict: 'TLE', score: 40, results: [
      r(0, 1, 'AC'), r(0, 2, 'AC'), r(1, 1, 'AC'), r(1, 2, 'AC'), r(2, 1, 'TLE', { time_ms: 1500 }), r(2, 2, 'SK'), r(2, 3, 'SK'), r(2, 4, 'SK')] });
    const { text } = await t.page(`/submissions/${id}`, t.alice);
    assert.match(text, /Test 2–4 được bỏ qua vì subtask đã dừng ở test 1\./);
    assert.equal((text.match(/class="skipnote"/g) ?? []).length, 1);
    assert.match(text, /&gt; 1,00 s/);
    assert.match(text, /<span class="tag">bỏ qua 2–4<\/span>/);
    assert.match(text, /40<small> \/ 100/);

    const j = t.addSub('bob', pid, { status: 'judging', verdict: null, score: null, results: [r(0, 1, 'AC'), r(0, 2, 'AC'), r(1, 1, 'AC')] });
    const body = await t.req(`/submissions/${j}/body`, t.bob);
    assert.equal(body.status, 200);
    assert.equal(body.headers.get('x-status'), 'judging');
    const frag = await body.text();
    assert.doesNotMatch(frag, /<html/);
    assert.match(frag, /class="row run"/);
    assert.match(frag, /Đang chạy/);
  } finally { await t.close(); }
});

test('compile error page shows the escaped compile log and no test strip', async () => {
  const t = await setup();
  try {
    const pid = t.addProblem('CAPDOI');
    const id = t.addSub('alice', pid, { verdict: 'CE', score: 0, log: "main.cpp:3:5: error: expected ';' <script>x</script>" });
    const { text } = await t.page(`/submissions/${id}`, t.alice);
    assert.match(text, /Thông báo biên dịch/);
    assert.match(text, /expected &#39;;&#39; &lt;script&gt;x&lt;\/script&gt;/);
    assert.doesNotMatch(text, /<script>x/);
    assert.doesNotMatch(text, /class="strip"/);

    // g++ quotes source lines, so the log is the author's code too
    for (const as of [t.bob, undefined]) {
      const other = (await t.page(`/submissions/${id}`, as)).text;
      assert.match(other, /Lỗi biên dịch/);
      assert.match(other, /Nhật ký biên dịch chỉ hiển thị với người nộp và giáo viên/);
      assert.doesNotMatch(other, /expected &#39;;&#39;|main\.cpp:3:5/);
    }
    assert.match((await t.page(`/submissions/${id}`, t.teacher)).text, /expected &#39;;&#39; &lt;script&gt;/);
  } finally { await t.close(); }
});

test('submissions list: mine filter, running-contest rows hidden, 50 visible rows per page', async () => {
  const t = await setup();
  try {
    const pid = t.addProblem('CAPDOI'), other = t.addProblem('KHAC');
    const now = Date.now();
    const cid = Number(t.db.prepare("INSERT INTO contests(name,format,start_at,end_at,created_at) VALUES('Giữa kỳ','icpc',?,?,0)").run(now - H, now + H).lastInsertRowid);
    t.db.prepare('INSERT INTO contest_problems VALUES(?,?,0)').run(cid, pid);
    t.db.prepare('INSERT INTO participants VALUES(?,?,0),(?,?,0)').run(cid, t.uid('alice'), cid, t.uid('bob'));
    const a = t.addSub('alice', pid);
    const hidden = t.addSub('bob', pid, { contest: cid });
    const b = t.addSub('bob', other);
    const link = (id) => new RegExp(`href="/submissions/${id}"`);

    const mine = (await t.page('/submissions?mine=1', t.alice)).text;
    assert.match(mine, link(a));
    assert.doesNotMatch(mine, link(b));
    const all = (await t.page('/submissions', t.alice)).text;
    assert.match(all, link(a));
    assert.match(all, link(b));
    assert.doesNotMatch(all, link(hidden));
    assert.match(all, /Của tôi/);
    assert.match((await t.page('/submissions', t.bob)).text, link(hidden));
    assert.match((await t.page('/submissions', t.teacher)).text, link(hidden));
    const filtered = (await t.page('/submissions?problem=KHAC', t.alice)).text;
    assert.match(filtered, link(b));
    assert.doesNotMatch(filtered, link(a));

    // 49 more visible rows (51 total visible) and several hidden ones: exactly one more page
    for (let i = 0; i < 49; i++) t.addSub('alice', other);
    for (let i = 0; i < 5; i++) t.addSub('bob', pid, { contest: cid });
    const p1 = (await t.page('/submissions', t.alice)).text;
    assert.match(p1, /aria-label="Trang 2"/);
    assert.doesNotMatch(p1, /aria-label="Trang 3"/);
    const p2 = (await t.page('/submissions?page=2', t.alice)).text;
    assert.equal((p2.match(/<tr>/g) ?? []).length - 1, 1, 'one data row on page 2');
    assert.match(p2, link(a));
  } finally { await t.close(); }
});

test('ranking orders by solved and marks the viewer; profile lists visible solved problems', async () => {
  const t = await setup();
  try {
    const p1 = t.addProblem('MOT'), p2 = t.addProblem('HAI'), secret = t.addProblem('BIMAT', 0);
    t.addSub('alice', p1);
    t.addSub('bob', p1); t.addSub('bob', p2); t.addSub('bob', secret);
    t.addSub('alice', p2, { verdict: 'WA', score: 40 });
    const rank = (await t.page('/ranking', t.alice)).text;
    assert.ok(rank.indexOf('>bob<') < rank.indexOf('>alice<'), 'bob (3 solved) above alice (1)');
    assert.match(rank, /<tr class="me"[^>]*>[\s\S]*?alice<em>bạn<\/em>/);

    const prof = await t.page('/users/BOB', t.alice);
    assert.equal(prof.status, 200);
    assert.match(prof.text, /href="\/problems\/MOT"/);
    assert.match(prof.text, /href="\/problems\/HAI"/);
    assert.doesNotMatch(prof.text, /BIMAT/);
    assert.match((await t.page('/users/bob', t.teacher)).text, /BIMAT/);
    assert.doesNotMatch((await t.page('/users/alice', t.bob)).text, /href="\/problems\/HAI"/);
    assert.equal((await t.req('/users/nobody')).status, 404);
  } finally { await t.close(); }
});
