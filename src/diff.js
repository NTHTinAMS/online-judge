const lines = (s) => {
  const a = s.split(/\r?\n/).map((l) => l.trimEnd());
  while (a.length && a.at(-1) === '') a.pop();
  return a;
};

export function firstDiffLine(expected, actual) {
  const a = lines(expected), b = lines(actual);
  for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) return i + 1;
  return -1;
}
