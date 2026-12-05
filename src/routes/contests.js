import { send, redirect, readBody, parseForm, notFound } from '../router.js';
import { contestState, joinContest, canViewProblem } from '../access.js';
import { contestBoard } from '../scoring.js';
import { contestStrip, stripState } from '../views/components.js';
import { contestList, contestPage, scoreboardPage, scoreboardBody } from '../views/contest.js';

const find = (ctx) => (/^\d+$/.test(ctx.params.id) ? ctx.db.prepare('SELECT * FROM contests WHERE id=?').get(ctx.params.id) ?? null : null);

// Everything a contest page shows to this viewer. problems[i].open: the viewer may open its contest
// problem page (the same rule as /contests/:id/problem/:letter); titles are shown only then.
function load(ctx, c) {
  const { db, user, now } = ctx;
  const state = contestState(c, now);
  const board = contestBoard(db, c, now);
  const me = (user && board.rows.find((r) => r.user.id === user.id)) ?? null;
  const rows = db.prepare('SELECT p.* FROM contest_problems cp JOIN problems p ON p.id=cp.problem_id WHERE cp.contest_id=? ORDER BY cp.position').all(c.id);
  const problems = board.problems.map((p, i) => ({ ...p, open: state !== 'upcoming' && canViewProblem(db, user, rows[i], now) }));
  const statuses = Object.fromEntries(problems.map((p, i) => [p.letter, stripState(me?.cells[i])]));
  const stops = state !== 'upcoming' && (me || user?.setter) ? problems : [];
  return { user, now, c, state, board, problems, me, strip: contestStrip({ contest: c, problems: stops, statuses, now }) };
}

export function register(router) {
  router.get('/contests', (ctx) => {
    const { db, user, now } = ctx;
    const contests = db.prepare('SELECT c.*, (SELECT COUNT(*) FROM participants pa WHERE pa.contest_id=c.id) n, EXISTS(SELECT 1 FROM participants pa WHERE pa.contest_id=c.id AND pa.user_id=?) joined FROM contests c ORDER BY c.start_at DESC, c.id DESC')
      .all(user?.id ?? 0).map((c) => ({ ...c, state: contestState(c, now) }));
    send(ctx.res, 200, contestList({ user, contests }));
  });

  router.get('/contests/:id', (ctx) => {
    const c = find(ctx);
    if (!c) return notFound(ctx.res, ctx.user);
    send(ctx.res, 200, contestPage(load(ctx, c)));
  });

  router.post('/contests/:id/join', async (ctx) => {
    const { db, user, res, now } = ctx;
    const c = find(ctx);
    if (!c) return notFound(res, user);
    if (!user) return redirect(res, `/login?next=${encodeURIComponent(`/contests/${c.id}`)}`, 303);
    const code = String(parseForm(await readBody(ctx.req, 4096)).code ?? '').trim();
    const r = joinContest(db, user, c, code, now);
    if (r.ok) return redirect(res, `/contests/${c.id}`, 303);
    send(res, 400, contestPage({ ...load(ctx, c), error: r.error }));
  });

  router.get('/contests/:id/scoreboard', (ctx) => {
    const c = find(ctx);
    if (!c) return notFound(ctx.res, ctx.user);
    send(ctx.res, 200, scoreboardPage(load(ctx, c)));
  });

  // The fragment public/js/contest.js swaps in every 15 s while the contest runs.
  router.get('/contests/:id/scoreboard/body', (ctx) => {
    const c = find(ctx);
    if (!c) return notFound(ctx.res, ctx.user);
    const d = load(ctx, c);
    ctx.res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'x-state': d.state, 'cache-control': 'no-store' });
    ctx.res.end(String(scoreboardBody(d)));
  });
}
