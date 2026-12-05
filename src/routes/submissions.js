import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { send, notFound } from '../router.js';
import { canSeeSubmission, canSeeCode } from '../access.js';
import { submissionPage, submissionBody, submissionList } from '../views/submission.js';

const PER_PAGE = 50;

// Everything the submission page needs, or null when the viewer may not see it.
function load(ctx) {
  const { db, user } = ctx;
  const sub = /^\d+$/.test(ctx.params.id) ? db.prepare('SELECT * FROM submissions WHERE id=?').get(ctx.params.id) : null;
  if (!sub || !canSeeSubmission(db, user, sub, ctx.now)) return null;
  const problem = db.prepare('SELECT * FROM problems WHERE id=?').get(sub.problem_id);
  const showCode = canSeeCode(user, sub);
  // Input / expected output of failed tests, read ONLY for sample groups and only for the author or a setter:
  // hidden test files are never opened here.
  const groups = JSON.parse(problem.groups), files = {};
  if (showCode) for (const x of JSON.parse(sub.results || '[]')) {
    const grp = groups[x.g];
    if (!grp?.sample || x.v === 'AC' || x.v === 'SK') continue;
    const f = join(ctx.dataDir, 'problems', String(problem.id), 'tests', grp.dir, String(x.t));
    try { files[`${x.g}:${x.t}`] = { in: readFileSync(f + '.in', 'utf8'), out: readFileSync(f + '.out', 'utf8') }; } catch { /* tests replaced since */ }
  }
  return {
    user, sub, problem, showCode, files,
    author: db.prepare('SELECT username, name FROM users WHERE id=?').get(sub.user_id),
    contest: sub.contest_id ? db.prepare('SELECT id, name FROM contests WHERE id=?').get(sub.contest_id) : null,
  };
}

export function register(router) {
  router.get('/submissions', (ctx) => {
    const { db, user, now, query } = ctx;
    const mine = !!user && query.get('mine') === '1';
    const problem = (query.get('problem') ?? '').trim().slice(0, 40);
    const where = [], args = [];
    if (mine) { where.push('s.user_id=?'); args.push(user.id); }
    if (problem) { where.push('p.code=?'); args.push(problem); }
    // shortcut: visibility is checked in JS, memoized per (own?, problem, contest) so it costs a few queries per distinct pair;
    // the SELECT still loads every matching row, so move the rules into SQL past ~100k submissions
    const seen = new Map();
    const visible = (s) => {
      const k = `${s.user_id === user?.id}:${s.problem_id}:${s.contest_id}`;
      if (!seen.has(k)) seen.set(k, canSeeSubmission(db, user, s, now));
      return seen.get(k);
    };
    const rows = db.prepare(`SELECT s.id, s.user_id, s.problem_id, s.contest_id, s.lang, s.status, s.verdict, s.score, s.time_ms, s.memory_kb, s.created_at,
      u.username, u.name, p.code, p.title, p.groups, p.time_ms limit_ms FROM submissions s JOIN users u ON u.id=s.user_id JOIN problems p ON p.id=s.problem_id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY s.id DESC`).all(...args).filter(visible);
    const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
    const page = Math.min(pages, Math.max(1, parseInt(query.get('page'), 10) || 1));
    send(ctx.res, 200, submissionList({ user, rows: rows.slice((page - 1) * PER_PAGE, page * PER_PAGE), page, pages, mine, problem, now }));
  });

  router.get('/submissions/:id', (ctx) => {
    const d = load(ctx);
    if (!d) return notFound(ctx.res, ctx.user);
    send(ctx.res, 200, submissionPage(d));
  });

  // The page's main content for the live poller; X-Status tells it when to stop.
  router.get('/submissions/:id/body', (ctx) => {
    const d = load(ctx);
    if (!d) return notFound(ctx.res, ctx.user);
    ctx.res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'x-status': d.sub.status, 'cache-control': 'no-store' });
    ctx.res.end(String(submissionBody(d)));
  });
}
