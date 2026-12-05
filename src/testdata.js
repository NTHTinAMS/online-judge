const MAX = 256 * 1024 * 1024;
const collator = new Intl.Collator('en', { numeric: true });

export function parseTestZip(entries) {
  let total = 0;
  const items = [];
  for (const e of entries) {
    const name = e.name.replaceAll('\\', '/');
    const segs = name.split('/').filter((s) => s && s !== '.');
    if (name.startsWith('/') || /^[A-Za-z]:/.test(name) || segs.includes('..')) return { error: `Đường dẫn không hợp lệ trong file zip: ${e.name}` };
    if (segs[0] === '__MACOSX' || segs.some((s) => s.startsWith('.')) || segs.at(-1) === 'Thumbs.db') continue;
    total += e.data.length;
    if (total > MAX) return { error: 'Dữ liệu test quá lớn (tối đa 256 MB sau khi giải nén)' };
    if (segs.length) items.push({ segs, data: e.data, dir: name.endsWith('/') });
  }
  // Strip one common root folder, but only when it wraps group folders (a lone `sub1/1.in` is a group).
  const root = items[0]?.segs[0];
  if (items.length && items.every((i) => i.segs[0] === root) && items.some((i) => i.segs.length >= 3 || i.segs.length === 2 && i.segs[1] === 'checker.cpp'))
    for (const i of items) i.segs.shift();

  let checker = null;
  const byDir = new Map();
  for (const { segs, data } of items) {
    if (segs.length === 1 && segs[0] === 'checker.cpp') checker = data;
    const m = segs.length === 2 && /^(\d+)\.(in|out)$/.exec(segs[1]);
    if (!m) continue;
    const g = byDir.get(segs[0]) ?? new Map();
    byDir.set(segs[0], g);
    if (g.get(+m[1])?.[m[2]]) return { error: `Trùng số test: ${segs[0]}/${+m[1]}.${m[2]} xuất hiện hai lần (ví dụ 01.${m[2]} và 1.${m[2]})` };
    g.set(+m[1], { ...g.get(+m[1]), [m[2]]: data });
  }

  const dirs = [...byDir.keys()].sort((a, b) => (b.startsWith('sample') - a.startsWith('sample')) || collator.compare(a, b));
  // label from the folder's number (sub3 -> Subtask 3); unnumbered or repeated numbers continue after the highest
  const numOf = new Map();
  for (const d of dirs) {
    const n = /\d+/.exec(d)?.[0];
    if (n && !d.startsWith('sample') && ![...numOf.values()].includes(+n)) numOf.set(d, +n);
  }
  let k = Math.max(0, ...numOf.values());
  const groups = [], files = [];
  for (const dir of dirs) {
    const nums = [...byDir.get(dir).keys()].sort((a, b) => a - b);
    for (const [i, n] of nums.entries()) {
      const t = byDir.get(dir).get(n);
      if (!t.in || !t.out) return { error: `Thiếu ${dir}/${n}.${t.in ? 'out' : 'in'} (đi cùng ${dir}/${n}.${t.in ? 'in' : 'out'})` };
      // runner, samples and diff read 1..tests, so renumber by numeric order
      files.push({ path: `${dir}/${i + 1}.in`, data: t.in }, { path: `${dir}/${i + 1}.out`, data: t.out });
    }
    const sample = dir.startsWith('sample');
    groups.push({ dir, label: sample ? 'Ví dụ' : `Subtask ${numOf.get(dir) ?? ++k}`, points: 0, note: '', tests: nums.length, sample });
  }
  if (!groups.length) return { error: 'Không tìm thấy bộ test nào (cần các thư mục chứa cặp N.in/N.out)' };
  // a folder with no N.in/N.out pairs gives no group (a 0-test group would award free points)
  const warnings = items.filter((i) => i.dir && i.segs.length === 1 && !byDir.has(i.segs[0])).map((i) => `Thư mục ${i.segs[0]} không có test nào nên bị bỏ qua`);
  return { groups, files, checker, warnings };
}
