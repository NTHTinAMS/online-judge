import { send, notFound } from '../router.js';
import { canViewProblem } from '../access.js';
import { globalRanking, maxPoints } from '../scoring.js';
import { rankingPage, profilePage } from '../views/users.js';

export function register(router) {
  router.get('/ranking', (ctx) => send(ctx.res, 200, rankingPage({ user: ctx.user, rows: globalRanking(ctx.db) })));

  router.get('/users/:username', (ctx) => {
    const { db, user, now } = ctx;
    const person = db.prepare('SELECT id, username, name FROM users WHERE username=?').get(ctx.params.username.toLowerCase());
    if (!person) return notFound(ctx.res, user);
    // solved = a finished full-score submission, the same rule as globalRanking
    const solved = db.prepare("SELECT p.*, MAX(s.score) best FROM submissions s JOIN problems p ON p.id=s.problem_id WHERE s.user_id=? AND s.status='done' GROUP BY p.id ORDER BY p.code")
      .all(person.id).filter((p) => maxPoints(p.groups) > 0 && p.best === maxPoints(p.groups));
    send(ctx.res, 200, profilePage({
      user, person, total: solved.length,
      solved: solved.filter((p) => canViewProblem(db, user, p, now)), // never leak a hidden problem's code
      rank: globalRanking(db).find((r) => r.user.id === person.id)?.rank,
      subs: db.prepare('SELECT COUNT(*) n FROM submissions WHERE user_id=?').get(person.id).n,
    }));
  });
}
