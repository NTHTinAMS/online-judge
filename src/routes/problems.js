import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { send, json, readBody, notFound } from '../router.js';
import { canViewProblem, submitContestId, canSeeSubmission, contestState } from '../access.js';
import { hasPending } from '../judge.js';
import { contestBoard } from '../scoring.js';
import { contestStrip } from '../views/components.js';
import { problemList, problemPage, LANGS } from '../views/problem.js';
import { resultPanel } from '../views/network.js';

const maxOf = (p) => JSON.parse(p.groups).reduce((s, g) => s + g.points, 0);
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

// ICPC: wrong attempts on a tried stop; IOI: points.
const stripState = (c) => !c ? undefined
  : c.kind === 'score' ? { state: c.max > 0 && c.score === c.max ? 'solved' : 'tried', n: c.score }
  : c.kind === 'judging' ? { state: 'pend' } : c.kind === 'tried' ? { state: 'tried', n: c.wrong } : { state: 'solved' };

function showProblem(ctx, p, contest = null) {
  const { db, user } = ctx;
  const rows = bests(db, 'WHERE problem_id=?', p.id);
  // panel: the viewer's latest submission on this problem, practice or contest alike
  const sub = user ? db.prepare('SELECT * FROM submissions WHERE user_id=? AND problem_id=? ORDER BY id DESC LIMIT 1').get(user.id, p.id) ?? null : null;
  send(ctx.res, 200, problemPage({ user, problem: p, samples: samplesOf(ctx.dataDir, p), stats: { solved: solvedBy(rows, maxOf(p)), tried: rows.length }, sub, contest }));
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
    if (!user) return json(res, { error: 'Bạn cần đăng nhập để nộp bài' }, 401);
    const p = db.prepare('SELECT * FROM problems WHERE code=?').get(ctx.params.code);
    if (!p || !canViewProblem(db, user, p, ctx.now)) return json(res, { error: 'Không tìm thấy bài tập' }, 404);
    let body = null;
    try { body = JSON.parse(await readBody(ctx.req, 256 * 1024)); } catch (e) { if (e?.status) throw e; }
    if (!body || typeof body !== 'object') return json(res, { error: 'Dữ liệu gửi lên không hợp lệ' }, 400);
    const { lang, source } = body; // body.contest_id is ignored: the tag comes from submitContestId only
    if (!LANGS.includes(lang)) return json(res, { error: 'Ngôn ngữ không hợp lệ' }, 400);
    if (typeof source !== 'string' || !source.trim()) return json(res, { error: 'Mã nguồn đang trống' }, 400);
    if (Buffer.byteLength(source) > 64 * 1024) return json(res, { error: 'Mã nguồn quá dài (tối đa 64 KB)' }, 400);
    if (!JSON.parse(p.groups).length) return json(res, { error: 'Bài này chưa có bộ test, hãy quay lại sau' }, 400);
    // no await between the check and the insert: node:sqlite is synchronous, so this cannot race
    if (hasPending(db, user.id)) return json(res, { error: 'Bài trước của bạn vẫn đang chấm' }, 400);
    const { lastInsertRowid } = db.prepare('INSERT INTO submissions(user_id,problem_id,contest_id,lang,source,created_at) VALUES(?,?,?,?,?,?)')
      .run(user.id, p.id, submitContestId(db, user, p, ctx.now), lang, source, ctx.now);
    json(res, { id: Number(lastInsertRowid) });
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
