// groups: problems.groups; results: runner test lines [{g,t,v,time_ms,mem_kb}]
export function scoreSubmission(groups, results) {
  const score = round2(groups.reduce((sum, grp, g) => sum + groupScore(grp, results.filter((x) => x.g === g && x.v === 'AC').length), 0));
  const verdict = results.find((x) => x.v !== 'AC' && x.v !== 'SK')?.v ?? 'AC';
  return { score, verdict, time_ms: Math.max(0, ...results.map((x) => x.time_ms)), memory_kb: Math.max(0, ...results.map((x) => x.mem_kb)) };
}

// batch (subtask): all tests or nothing; per-test group (batch: false): the share of accepted tests, to 2 decimals
export const groupScore = (grp, acs) => (grp.batch === false ? round2((grp.points * acs) / grp.tests) : acs === grp.tests ? grp.points : 0);
export const round2 = (x) => Math.round(x * 100) / 100;

export const maxPoints = (groupsJson) => JSON.parse(groupsJson).reduce((s, g) => s + g.points, 0);
const rankRows = (rows, same) => rows.forEach((r, i) => { r.rank = i && same(rows[i - 1], r) ? rows[i - 1].rank : i + 1; });
const person = (u) => ({ id: u.id, username: u.username, name: u.name });

export function contestBoard(db, contest, now) {
  const problems = db.prepare('SELECT p.id, p.code, p.title, p.groups FROM contest_problems cp JOIN problems p ON p.id=cp.problem_id WHERE cp.contest_id=? ORDER BY cp.position').all(contest.id)
    .map((p, i) => ({ id: Number(p.id), letter: String.fromCharCode(65 + i), code: p.code, title: p.title, max: maxPoints(p.groups), stat: { a: 0, b: 0 } }));
  const users = db.prepare('SELECT u.id, u.username, u.name FROM participants pa JOIN users u ON u.id=pa.user_id WHERE pa.contest_id=?').all(contest.id);
  const subs = db.prepare('SELECT * FROM submissions WHERE contest_id=? AND user_id IN (SELECT user_id FROM participants WHERE contest_id=?) ORDER BY id').all(contest.id, contest.id);
  const icpc = contest.format === 'icpc';
  const first = new Map(); // problem id -> earliest solve time
  const rows = users.map((u) => {
    const mine = subs.filter((s) => s.user_id === u.id);
    let total = 0, penalty = 0;
    const cells = problems.map((p) => {
      const ps = mine.filter((s) => s.problem_id === p.id);
      if (!ps.length) return null;
      p.stat.b++;
      const full = (s) => p.max > 0 && s.status === 'done' && s.score === p.max; // shortcut: a 0-point problem is never solved
      if (!icpc) {
        const score = Math.max(0, ...ps.map((s) => (s.status === 'done' ? s.score ?? 0 : 0)));
        total = round2(total + score); // per-test scores have decimals
        if (score === p.max && p.max > 0) p.stat.a++;
        return { kind: 'score', score, max: p.max, ...(ps.some((s) => s.status !== 'done') && { judging: true }) };
      }
      const win = ps.find(full);
      const wrong = ps.filter((s) => s.status === 'done' && !['CE', 'IE'].includes(s.verdict) && !full(s) && (!win || s.id < win.id)).length;
      if (!win) return { kind: ps.some((s) => s.status !== 'done') ? 'judging' : 'tried', wrong, minutes: null };
      const minutes = Math.floor((win.created_at - contest.start_at) / 60000);
      total++; penalty += minutes + 20 * wrong; p.stat.a++;
      if (!first.has(p.id) || win.created_at < first.get(p.id)) first.set(p.id, win.created_at);
      return { kind: 'solved', wrong, minutes, at: win.created_at };
    });
    return { user: person(u), total, penalty, cells };
  });
  for (const r of rows) r.cells.forEach((c, i) => {
    if (c?.kind === 'solved' && c.at === first.get(problems[i].id)) c.kind = 'first';
    if (c) delete c.at;
  });
  rows.sort((a, b) => b.total - a.total || (icpc ? a.penalty - b.penalty : 0) || a.user.id - b.user.id);
  rankRows(rows, (a, b) => a.total === b.total && (!icpc || a.penalty === b.penalty));
  return { problems: problems.map(({ max, ...p }) => p), rows: rows.map(({ rank, user, total, penalty, cells }) => ({ rank, user, total, penalty, cells })) };
}

export function globalRanking(db) {
  const probs = new Map(db.prepare('SELECT id, groups FROM problems').all().map((p) => [Number(p.id), maxPoints(p.groups)]));
  const solved = new Map();
  for (const s of db.prepare("SELECT DISTINCT user_id, problem_id, score FROM submissions WHERE status='done'").all())
    if (probs.get(Number(s.problem_id)) > 0 && s.score === probs.get(Number(s.problem_id))) (solved.get(Number(s.user_id)) ?? solved.set(Number(s.user_id), new Set()).get(Number(s.user_id))).add(Number(s.problem_id));
  const rows = db.prepare('SELECT id, username, name FROM users').all().filter((u) => solved.has(Number(u.id)))
    .map((u) => ({ user: person(u), solved: solved.get(Number(u.id)).size }))
    .sort((a, b) => b.solved - a.solved || a.user.id - b.user.id);
  rankRows(rows, (a, b) => a.solved === b.solved);
  return rows.map(({ rank, user, solved }) => ({ rank, user, solved }));
}
