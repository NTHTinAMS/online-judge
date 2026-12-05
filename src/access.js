export const contestState = (c, now) => (now < c.start_at ? 'upcoming' : now < c.end_at ? 'running' : 'ended');

export function canViewProblem(db, user, problem, now) {
  if (user?.setter || problem.public) return true;
  if (!user) return false;
  return !!db.prepare('SELECT 1 FROM contest_problems cp JOIN participants pa ON pa.contest_id=cp.contest_id JOIN contests c ON c.id=cp.contest_id WHERE cp.problem_id=? AND pa.user_id=? AND c.start_at<=?').get(problem.id, user.id, now);
}

export function submitContestId(db, user, problem, now) {
  if (!user) return null;
  const row = db.prepare('SELECT c.id FROM contests c JOIN contest_problems cp ON cp.contest_id=c.id JOIN participants pa ON pa.contest_id=c.id WHERE cp.problem_id=? AND pa.user_id=? AND c.start_at<=? AND ?<c.end_at ORDER BY c.id LIMIT 1').get(problem.id, user.id, now, now);
  return row ? Number(row.id) : null;
}

export function canSeeSubmission(db, viewer, sub, now) {
  if (viewer?.id === sub.user_id || viewer?.setter) return true;
  const problem = db.prepare('SELECT * FROM problems WHERE id=?').get(sub.problem_id);
  if (!canViewProblem(db, viewer, problem, now)) return false;
  if (!sub.contest_id) return true;
  return contestState(db.prepare('SELECT * FROM contests WHERE id=?').get(sub.contest_id), now) === 'ended';
}

// Setters (teachers) review every student's code; students see only their own.
export const canSeeCode = (viewer, sub) => viewer?.id === sub.user_id || !!viewer?.setter;

export function joinContest(db, user, contest, code, now) {
  if (contest.invite_code && code !== contest.invite_code) return { error: 'Mã mời không đúng' };
  if (contestState(contest, now) === 'ended') return { error: 'Contest đã kết thúc' };
  db.prepare('INSERT OR IGNORE INTO participants(contest_id,user_id,joined_at) VALUES(?,?,?)').run(contest.id, user.id, now);
  return { ok: true };
}
