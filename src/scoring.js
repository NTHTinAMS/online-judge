// groups: problems.groups; results: runner test lines [{g,t,v,time_ms,mem_kb}]
export function scoreSubmission(groups, results) {
  const score = groups.reduce((sum, grp, g) => sum + (results.filter((x) => x.g === g && x.v === 'AC').length === grp.tests ? grp.points : 0), 0);
  const verdict = results.find((x) => x.v !== 'AC' && x.v !== 'SK')?.v ?? 'AC';
  return { score, verdict, time_ms: Math.max(0, ...results.map((x) => x.time_ms)), memory_kb: Math.max(0, ...results.map((x) => x.mem_kb)) };
}
