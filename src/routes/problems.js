import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { send, json, readBody, notFound } from '../router.js';
import { canViewProblem, submitContestId, canSeeSubmission, contestState } from '../access.js';
import { hasPending, runCode } from '../judge.js';
import { contestBoard, maxPoints } from '../scoring.js';
import { contestStrip, stripState } from '../views/components.js';
import { problemList, problemPage, LANGS } from '../views/problem.js';
import { resultPanel } from '../views/network.js';

const maxOf = (p) => maxPoints(p.groups);
// One row per (problem, user who submitted): best finished score, null while none is done.
const bests = (db, where = '', ...args) => db.prepare(`SELECT problem_id, user_id, MAX(CASE WHEN status='done' THEN score END) best FROM submissions ${where} GROUP BY problem_id, user_id`).all(...args);
const solvedBy = (rows, max) => rows.filter((r) => max > 0 && r.best === max).length;
// "cap doi" finds "Cặp đôi": students often type without diacritics
const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replaceAll('đ', 'd');

function samplesOf(dataDir, p) {
  const out = [];
  for (const g of JSON.parse(p.groups).filter((g) => g.sample)) for (let n = 1; n <= g.tests; n++) {
    const f = join(dataDir, 'problems', String(p.id), 'tests', g.dir, String(n));
    try { out.push({ in: readFileSync(f + '.in', 'utf8'), out: readFileSync(f + '.out', 'utf8') }); } catch { /* tests not uploaded yet */ }
  }
  return out;
}

function showProblem(ctx, p, contest = null) {
  const { db, user } = ctx;
  const rows = bests(db, 'WHERE problem_id=?', p.id);
  // panel: the viewer's latest submission on this problem, practice or contest alike
  const sub = user ? db.prepare('SELECT * FROM submissions WHERE user_id=? AND problem_id=? ORDER BY id DESC LIMIT 1').get(user.id, p.id) ?? null : null;
  send(ctx.res, 200, problemPage({ user, problem: p, samples: samplesOf(ctx.dataDir, p), stats: { solved: solvedBy(rows, maxOf(p)), tried: rows.length }, sub, contest }));
}

// Each run is a container started while the request waits; more at once would steal CPU from the judge worker (false TLEs).
// shortcut: in-memory, one server process only; move to a queue if runs ever need to survive restarts or scale out
const running = new Set(), MAX_RUNS = 2;

// Shared checks of submit and run: login, problem visible, JSON body, language, source size.
async function readCode(ctx, limit) {
  const { db, user } = ctx;
  if (!user) return { status: 401, error: 'Bạn cần đăng nhập để nộp bài' };
  const p = db.prepare('SELECT * FROM problems WHERE code=?').get(ctx.params.code);
  if (!p || !canViewProblem(db, user, p, ctx.now)) return { status: 404, error: 'Không tìm thấy bài tập' };
  let body = null;
  try { body = JSON.parse(await readBody(ctx.req, limit)); } catch (e) { if (e?.status) throw e; }
  if (!body || typeof body !== 'object') return { status: 400, error: 'Dữ liệu gửi lên không hợp lệ' };
  const { lang, source } = body;
  if (!LANGS.includes(lang)) return { status: 400, error: 'Ngôn ngữ không hợp lệ' };
  if (typeof source !== 'string' || !source.trim()) return { status: 400, error: 'Mã nguồn đang trống' };
  if (Buffer.byteLength(source) > 64 * 1024) return { status: 400, error: 'Mã nguồn quá dài (tối đa 64 KB)' };
  return { p, body, lang, source };
}

export function register(router) {
  router.get('/problems', (ctx) => {
    const { db, user, now } = ctx;
    const q = (ctx.query.get('q') ?? '').trim().slice(0, 100), f = fold(q);
    const rows = bests(db);
    const problems = db.prepare('SELECT * FROM problems ORDER BY code').all()
      .filter((p) => canViewProblem(db, user, p, now) && (!f || fold(`${p.code} ${p.title}`).includes(f)))
      .map((p) => {
        const max = maxOf(p), mine = rows.filter((r) => r.problem_id === p.id);
        return { code: p.code, title: p.title, max, solved: solvedBy(mine, max), best: (user && mine.find((r) => r.user_id === user.id)?.best) ?? null };
      });
    send(ctx.res, 200, problemList({ user, problems, q }));
  });

  router.get('/problems/:code', (ctx) => {
    const p = ctx.db.prepare('SELECT * FROM problems WHERE code=?').get(ctx.params.code);
    if (!p || !canViewProblem(ctx.db, ctx.user, p, ctx.now)) return notFound(ctx.res, ctx.user);
    showProblem(ctx, p);
  });

  router.get('/contests/:id/problem/:letter', (ctx) => {
    const { db, user, now } = ctx, letter = ctx.params.letter;
    const c = db.prepare('SELECT * FROM contests WHERE id=?').get(ctx.params.id);
    if (!c || !/^[A-Z]$/.test(letter) || contestState(c, now) === 'upcoming') return notFound(ctx.res, user);
    const list = db.prepare('SELECT p.* FROM contest_problems cp JOIN problems p ON p.id=cp.problem_id WHERE cp.contest_id=? ORDER BY cp.position').all(c.id)
      .map((p, i) => ({ ...p, letter: String.fromCharCode(65 + i) }));
    const p = list.find((x) => x.letter === letter);
    if (!p || !canViewProblem(db, user, p, now)) return notFound(ctx.res, user);
    const row = user && contestBoard(db, c, now).rows.find((r) => r.user.id === user.id);
    const statuses = Object.fromEntries(list.map((x, i) => [x.letter, stripState(row?.cells[i])]));
    showProblem(ctx, p, { contest: c, letter, strip: contestStrip({ contest: c, problems: list, statuses, currentLetter: letter, now }) });
  });

  router.post('/problems/:code/submit', async (ctx) => {
    const { db, user, res } = ctx;
    const r = await readCode(ctx, 256 * 1024);
    if (r.error) return json(res, { error: r.error }, r.status);
    const { p, lang, source } = r; // body.contest_id is ignored: the tag comes from submitContestId only
    if (!JSON.parse(p.groups).length) return json(res, { error: 'Bài này chưa có bộ test, hãy quay lại sau' }, 400);
    // no await between the check and the insert: node:sqlite is synchronous, so this cannot race
    if (hasPending(db, user.id)) return json(res, { error: 'Bài trước của bạn vẫn đang chấm' }, 400);
    const { lastInsertRowid } = db.prepare('INSERT INTO submissions(user_id,problem_id,contest_id,lang,source,created_at) VALUES(?,?,?,?,?,?)')
      .run(user.id, p.id, submitContestId(db, user, p, ctx.now), lang, source, ctx.now);
    json(res, { id: Number(lastInsertRowid) });
  });

  // "Chạy thử": runs the code on the given tests (samples or the student's own input) right away; nothing is stored.
  router.post('/problems/:code/run', async (ctx) => {
    const { user, res } = ctx;
    const r = await readCode(ctx, 1024 * 1024);
    if (r.error) return json(res, { error: r.error }, r.status);
    const tests = r.body.tests;
    if (!Array.isArray(tests) || !tests.length || tests.length > 10 || !tests.every((t) => t && typeof t.in === 'string' && (t.out == null || typeof t.out === 'string'))
      || tests.reduce((n, t) => n + Buffer.byteLength(t.in) + Buffer.byteLength(t.out ?? ''), 0) > 512 * 1024)
      return json(res, { error: 'Input chạy thử không hợp lệ (tối đa 10 test, 512 KB)' }, 400);
    if (running.has(user.id)) return json(res, { error: 'Lần chạy trước của bạn chưa xong' }, 429);
    if (running.size >= MAX_RUNS) return json(res, { error: 'Máy chấm đang bận, hãy thử lại sau vài giây' }, 429);
    running.add(user.id);
    try {
      const out = await runCode(r.p, { lang: r.lang, source: r.source, tests: tests.map((t) => ({ in: t.in, out: t.out ?? null })) }, { spawnRunner: ctx.spawnRunner });
      json(res, out, out.error ? 500 : 200);
    } finally { running.delete(user.id); }
  });

  router.get('/submissions/:id/panel', (ctx) => {
    const { db, user, res } = ctx;
    const sub = /^\d+$/.test(ctx.params.id) ? db.prepare('SELECT * FROM submissions WHERE id=?').get(ctx.params.id) : null;
    if (!sub || !canSeeSubmission(db, user, sub, ctx.now)) return notFound(res, user);
    const p = db.prepare('SELECT * FROM problems WHERE id=?').get(sub.problem_id);
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'x-status': sub.status, 'cache-control': 'no-store' });
    res.end(String(resultPanel(p, sub, user)));
  });
}
