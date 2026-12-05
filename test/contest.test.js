import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers.js';
import { contestStrip, stripState } from '../src/views/components.js';

const H = 3600000, M = 60000;
const G = JSON.stringify([{ dir: 'sample', label: 'Ví dụ', points: 0, tests: 1, sample: true }, { dir: 'sub1', label: 'Subtask 1', points: 100, tests: 1, sample: false }]);

async function setup() {
  const s = await startTestServer();
  const teacher = s.signup('teacher', { setter: true });
  const alice = s.signup('alice'), bob = s.signup('bob'), carol = s.signup('carol');
  const req = (path, { as, method = 'GET', body } = {}) => fetch(s.url + path, {
    method, body, redirect: 'manual',
    headers: { ...(as ? { cookie: as } : {}), ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) },
  });
  const text = async (path, as) => { const r = await req(path, { as }); assert.equal(r.status, 200, path); return r.text(); };
  const uid = (name) => Number(s.db.prepare('SELECT id FROM users WHERE username=?').get(name).id);
  const now = Date.now();
  let n = 0;
  // A contest with two hidden problems; start/end relative to now.
  const contest = ({ format = 'icpc', start = now - H, end = now + H, code = null, name = 'Giữa kỳ' } = {}) => {
    const id = Number(s.db.prepare('INSERT INTO contests(name,format,start_at,end_at,invite_code,created_at) VALUES(?,?,?,?,?,0)').run(name, format, start, end, code).lastInsertRowid);
    for (const [i, title] of ['Bí mật Một', 'Bí mật Hai'].entries()) {
      n++;
      const pid = Number(s.db.prepare('INSERT INTO problems(code,title,public,groups,created_at) VALUES(?,?,0,?,0)').run(`SECRET${n}`, `${title} ${n}`, G).lastInsertRowid);
      s.db.prepare('INSERT INTO contest_problems VALUES(?,?,?)').run(id, pid, i);
    }
    return { id, start, pids: s.db.prepare('SELECT problem_id FROM contest_problems WHERE contest_id=? ORDER BY position').all(id).map((r) => Number(r.problem_id)) };
  };
  const join = (c, ...names) => { for (const u of names) s.db.prepare('INSERT INTO participants VALUES(?,?,0)').run(c.id, uid(u)); };
  const sub = (c, u, i, { at, score = null, verdict = null, status = 'done' }) =>
    s.db.prepare("INSERT INTO submissions(user_id,problem_id,contest_id,lang,source,status,verdict,score,created_at) VALUES(?,?,?,'cpp17','x',?,?,?,?)").run(uid(u), c.pids[i], c.id, status, verdict, score, c.start + at);
  return { ...s, teacher, alice, bob, carol, req, text, uid, contest, join, sub, now };
}

test('join: wrong invite code re-renders with the error, right code adds the participant; login required', async () => {
  const t = await setup();
  try {
    const c = t.contest({ code: 'sec' });
    const page = await t.text(`/contests/${c.id}`, t.alice);
    assert.match(page, /name="code"/);
    const bad = await t.req(`/contests/${c.id}/join`, { as: t.alice, method: 'POST', body: 'code=nope' });
    assert.equal(bad.status, 400);
    assert.match(await bad.text(), /Mã mời không đúng/);
    assert.equal(t.db.prepare('SELECT COUNT(*) n FROM participants').get().n, 0);
    const ok = await t.req(`/contests/${c.id}/join`, { as: t.alice, method: 'POST', body: 'code=sec' });
    assert.equal(ok.status, 303);
    assert.equal(ok.headers.get('location'), `/contests/${c.id}`);
    assert.ok(t.db.prepare('SELECT 1 FROM participants WHERE contest_id=? AND user_id=?').get(c.id, t.uid('alice')));
    assert.doesNotMatch(await t.text(`/contests/${c.id}`, t.alice), /name="code"/); // joined: no form

    const out = await t.req(`/contests/${c.id}/join`, { method: 'POST', body: 'code=sec' });
    assert.equal(out.status, 303);
    assert.equal(out.headers.get('location'), `/login?next=${encodeURIComponent(`/contests/${c.id}`)}`);

    const open = t.contest({ start: t.now + H, end: t.now + 2 * H }); // no invite code, upcoming: join allowed, no code field
    assert.doesNotMatch(await t.text(`/contests/${open.id}`, t.bob), /name="code"/);
    assert.equal((await t.req(`/contests/${open.id}/join`, { as: t.bob, method: 'POST', body: '' })).status, 303);
    assert.equal((await t.req('/contests/abc')).status, 404);
    assert.equal((await t.req('/contests/999')).status, 404);
  } finally { await t.close(); }
});

test('contest problem page: 404 before start, 200 for joined users while running; titles never leak before start', async () => {
  const t = await setup();
  try {
    const c = t.contest({ start: t.now + H, end: t.now + 2 * H });
    t.join(c, 'alice');
    assert.equal((await t.req(`/contests/${c.id}/problem/A`, { as: t.alice })).status, 404);
    for (const path of [`/contests/${c.id}`, `/contests/${c.id}/scoreboard`, '/contests']) {
      const html = await t.text(path, t.alice);
      assert.doesNotMatch(html, /Bí mật|SECRET/, path);
    }
    t.db.prepare('UPDATE contests SET start_at=? WHERE id=?').run(t.now - H, c.id);
    const page = await t.req(`/contests/${c.id}/problem/A`, { as: t.alice });
    assert.equal(page.status, 200);
    assert.match(await page.text(), /\/public\/js\/contest\.js/);
    assert.equal((await t.req(`/contests/${c.id}/problem/A`, { as: t.bob })).status, 404);
    const overview = await t.text(`/contests/${c.id}`, t.alice);
    assert.match(overview, /href="\/contests\/\d+\/problem\/A"[^>]*>[^<]*Bí mật Một/);
    assert.doesNotMatch(await t.text(`/contests/${c.id}`, t.bob), /Bí mật/); // not joined: letters only
  } finally { await t.close(); }
});

test('ICPC scoreboard: first-solve cell, shared ranks on a tie, the viewer row', async () => {
  const t = await setup();
  try {
    const c = t.contest();
    t.join(c, 'alice', 'bob', 'carol');
    t.sub(c, 'alice', 0, { at: 10 * M, score: 100, verdict: 'AC' });
    t.sub(c, 'bob', 0, { at: 20 * M, score: 100, verdict: 'AC' });
    t.sub(c, 'carol', 0, { at: 20 * M + 5000, score: 100, verdict: 'AC' });
    t.sub(c, 'carol', 1, { at: 30 * M, score: 0, verdict: 'WA' });
    t.sub(c, 'bob', 1, { at: 31 * M, status: 'judging' });
    const html = await t.text(`/contests/${c.id}/scoreboard`, t.bob);
    assert.match(html, /class="ck ok first"[^>]*>[^]*?<span class="sr">Bài A: đúng ở phút 10, giải đầu tiên<\/span>/);
    assert.equal(html.match(/<td class="rk">2<\/td>/g)?.length, 2);
    const me = html.split('<tr class="me"')[1]?.split('</tr>')[0] ?? '';
    assert.match(me, /bob<em>bạn<\/em>/);
    assert.match(me, /class="ck pend"/);
    assert.match(html, /class="ck no"[^>]*><b aria-hidden="true">−1<\/b>/);
    assert.match(html, /Bạn đang hạng <b>2<\/b>/);
    assert.match(html, /\/public\/js\/contest\.js/);
    assert.doesNotMatch(html, /Bí mật|SECRET/); // the header carries letters only

    const anon = await t.text(`/contests/${c.id}/scoreboard`);
    assert.doesNotMatch(anon, /class="me"/);
    const frag = await t.req(`/contests/${c.id}/scoreboard/body`, { as: t.bob });
    assert.equal(frag.status, 200);
    assert.equal(frag.headers.get('x-state'), 'running');
    assert.match(await frag.text(), /^<div class="board-page" id="board"/);
    assert.equal((await t.req('/contests/999/scoreboard/body')).status, 404);
  } finally { await t.close(); }
});

test('IOI scoreboard shows the best score per problem; strip: judging wins, partial is not wrong', async () => {
  const t = await setup();
  try {
    const c = t.contest({ format: 'ioi', start: t.now - 2 * H, end: t.now - H });
    t.join(c, 'alice', 'bob');
    t.sub(c, 'alice', 0, { at: M, score: 40, verdict: 'WA' });
    t.sub(c, 'alice', 0, { at: 2 * M, score: 70, verdict: 'WA' });
    t.sub(c, 'alice', 0, { at: 3 * M, score: 30, verdict: 'WA' });
    t.sub(c, 'bob', 1, { at: M, score: 100, verdict: 'AC' });
    const html = await t.text(`/contests/${c.id}/scoreboard`, t.alice);
    assert.match(html, /class="pt part" title="Bài A: 70 điểm"><b>70<\/b>/);
    assert.doesNotMatch(html, /<b>40<\/b>|<b>30<\/b>/);
    assert.match(html, /class="pt full"[^>]*><b>100<\/b>/);
    assert.match(html, /Kết quả cuối cùng/);
    assert.match(html, /class="cstop part"><a [^>]*aria-label="A · 70 điểm"[^>]*data-n="70"/);

    t.db.prepare('UPDATE contests SET end_at=? WHERE id=?').run(t.now + H, c.id);
    t.sub(c, 'alice', 0, { at: 4 * M, status: 'queued' });
    const live = await t.text(`/contests/${c.id}`, t.alice);
    assert.match(live, /class="cstop pend"><a [^>]*aria-label="A · Đang chấm"/);
  } finally { await t.close(); }
});

test('stripState maps board cells', () => {
  assert.equal(stripState(null), undefined);
  assert.deepEqual(stripState({ kind: 'score', score: 100, max: 100 }), { state: 'solved', n: 100 });
  assert.deepEqual(stripState({ kind: 'score', score: 40, max: 100 }), { state: 'part', n: 40 });
  assert.deepEqual(stripState({ kind: 'score', score: 0, max: 100 }), { state: 'tried', n: 0 });
  assert.deepEqual(stripState({ kind: 'score', score: 40, max: 100, judging: true }), { state: 'pend' });
  assert.deepEqual(stripState({ kind: 'judging', wrong: 1 }), { state: 'pend' });
  assert.deepEqual(stripState({ kind: 'tried', wrong: 2 }), { state: 'tried', n: 2 });
  assert.deepEqual(stripState({ kind: 'first', wrong: 0, minutes: 3 }), { state: 'solved' });
  const now = Date.now();
  const s = String(contestStrip({ contest: { id: 1, name: 'X', format: 'ioi', start_at: now - H, end_at: now + H }, problems: [{ letter: 'A' }], statuses: { A: { state: 'part', n: 40 } }, now }));
  assert.match(s, /class="cstop part"><a [^>]*aria-label="A · 40 điểm"[^>]*data-n="40"/);
  assert.match(s, new RegExp(`data-now="${now}"`));
});

test('empty board; contest list sections', async () => {
  const t = await setup();
  try {
    const c = t.contest({ name: 'Đang thi <b>' });
    t.join(c, 'alice', 'bob');
    const html = await t.text(`/contests/${c.id}/scoreboard`, t.alice);
    assert.match(html, /Chưa có ai nộp bài/);
    assert.match(html, new RegExp(`class="btn btn-pri" href="/contests/${c.id}/problem/A"`));
    t.contest({ name: 'Sắp thi', start: t.now + H, end: t.now + 2 * H });
    t.contest({ name: 'Đã thi', start: t.now - 3 * H, end: t.now - 2 * H });
    const list = await t.text('/contests', t.alice);
    assert.match(list, /Đang diễn ra[^]*Đang thi &lt;b&gt;[^]*Sắp diễn ra[^]*Sắp thi[^]*Đã kết thúc[^]*Đã thi/);
    assert.match(list, /<td class="num">2<\/td>/); // participant count
  } finally { await t.close(); }
});
