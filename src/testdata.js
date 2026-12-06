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
  // Strip one common root folder when it wraps group folders, or when it is a plain folder of tests
  // (a lone `sub1/1.in` stays a subtask; a lone `tests/1.in` is the per-test group).
  const root = items[0]?.segs[0];
  if (items.length && items.every((i) => i.segs[0] === root) && (items.some((i) => i.segs.length >= 3 || i.segs.length === 2 && i.segs[1] === 'checker.cpp') || !/^(sample|sub)/i.test(root)))
    for (const i of items) i.segs.shift();

  let checker = null;
  const byDir = new Map(); // '' = tests at the zip root: one per-test (non-batch) group
  const at = (dir) => (dir ? `${dir}/` : '');
  for (const { segs, data } of items) {
    if (segs.length === 1 && segs[0] === 'checker.cpp') checker = data;
    const m = segs.length <= 2 && /^(\d+)\.(in|inp|out)$/.exec(segs.at(-1));
    if (!m) continue;
    const dir = segs.length === 2 ? segs[0] : '', ext = m[2] === 'out' ? 'out' : 'in';
    const g = byDir.get(dir) ?? new Map();
    byDir.set(dir, g);
    if (g.get(+m[1])?.[ext]) return { error: `Trùng số test: ${at(dir)}${+m[1]}.${ext} xuất hiện hai lần (ví dụ 01.${ext} và 1.${ext}, hoặc 1.in và 1.inp)` };
    g.set(+m[1], { ...g.get(+m[1]), [ext]: data });
  }
  const sub = byDir.has('') && [...byDir.keys()].find((d) => d && !d.startsWith('sample'));
  if (sub) return { error: `Không trộn test ở gốc zip với thư mục ${sub}/: chia hết test vào các thư mục sub1/, sub2/… (chấm theo subtask), hoặc để hết ở gốc zip (chấm từng test)` };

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
      if (!t.in || !t.out) return { error: `Thiếu ${at(dir)}${n}.${t.in ? 'out' : 'in'} (đi cùng ${at(dir)}${n}.${t.in ? 'in' : 'out'})` };
      // runner, samples and diff read 1..tests, so renumber by numeric order
      files.push({ path: `${dir || 'all'}/${i + 1}.in`, data: t.in }, { path: `${dir || 'all'}/${i + 1}.out`, data: t.out });
    }
    const sample = dir.startsWith('sample');
    if (!dir) groups.push({ dir: 'all', label: 'Các test', points: 0, note: '', tests: nums.length, sample, batch: false });
    else groups.push({ dir, label: sample ? 'Ví dụ' : `Subtask ${numOf.get(dir) ?? ++k}`, points: 0, note: '', tests: nums.length, sample });
  }
  if (!groups.length) return { error: 'Không tìm thấy bộ test nào (cần các cặp N.in/N.out, hoặc N.inp/N.out, ở gốc zip hoặc trong các thư mục sub1/, sub2/…)' };
  // a folder with no N.in/N.out pairs gives no group (a 0-test group would award free points)
  const warnings = items.filter((i) => i.dir && i.segs.length === 1 && !byDir.has(i.segs[0])).map((i) => `Thư mục ${i.segs[0]} không có test nào nên bị bỏ qua`);
  return { groups, files, checker, warnings };
}
