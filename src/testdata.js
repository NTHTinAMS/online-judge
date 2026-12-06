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
  const TEST = /^(.+)\.(in|inp|out)$/i;
  const at = (dir) => (dir ? `${dir}/` : '');
  // Subtask mode when a top folder named sub… holds tests: each top folder is a group.
  // Otherwise every test pair anywhere in the zip (1.in, test01/01.inp, Test1/BAI.INP…) joins one per-test group.
  const subMode = items.some((i) => i.segs.length > 1 && /^sub/i.test(i.segs[0]) && TEST.test(i.segs.at(-1)));
  const byDir = new Map(); // group folder -> Map(test name -> {in, out}); '' = the per-test group
  for (const { segs, data } of items) {
    if (segs.length === 1 && segs[0] === 'checker.cpp') checker = data;
    const m = TEST.exec(segs.at(-1));
    if (!m) continue;
    const top = segs.length > 1 ? segs[0] : '';
    const dir = subMode || top.startsWith('sample') ? top : '';
    if (subMode && !dir) return { error: `Không trộn test ở gốc zip (${segs[0]}) với thư mục sub1/, sub2/…: chia hết test vào các thư mục subtask, hoặc bỏ các thư mục sub… để chấm từng test` };
    // the pair is matched by its path without the extension; 01 and 1 are the same test
    const name = [...segs.slice(dir ? 1 : 0, -1), m[1]].join('/'), key = /^\d+$/.test(name) ? String(+name) : name;
    const ext = m[2].toLowerCase() === 'out' ? 'out' : 'in';
    const g = byDir.get(dir) ?? new Map();
    byDir.set(dir, g);
    if (g.get(key)?.[ext]) return { error: `Trùng test: ${at(dir)}${key}.${ext} xuất hiện hai lần (ví dụ 01.${ext} và 1.${ext}, hoặc .in và .inp)` };
    g.set(key, { ...g.get(key), [ext]: data });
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
    const names = [...byDir.get(dir).keys()].sort(collator.compare);
    for (const [i, n] of names.entries()) {
      const t = byDir.get(dir).get(n);
      if (!t.in || !t.out) return { error: `Thiếu ${at(dir)}${n}.${t.in ? 'out' : 'in'} (đi cùng ${at(dir)}${n}.${t.in ? 'in' : 'out'})` };
      // runner, samples and diff read 1..tests, so renumber in natural order
      files.push({ path: `${dir || 'all'}/${i + 1}.in`, data: t.in }, { path: `${dir || 'all'}/${i + 1}.out`, data: t.out });
    }
    const sample = dir.startsWith('sample');
    // per-test group: the teacher only sets the total; it defaults to 100
    if (!dir) groups.push({ dir: 'all', label: 'Các test', points: 100, note: '', tests: names.length, sample, batch: false });
    else groups.push({ dir, label: sample ? 'Ví dụ' : `Subtask ${numOf.get(dir) ?? ++k}`, points: 0, note: '', tests: names.length, sample });
  }
  if (!groups.length) return { error: 'Không tìm thấy bộ test nào (cần các cặp file .in hoặc .inp và .out cùng tên)' };
  // a sub folder with no test pairs gives no group (a 0-test group would award free points)
  const warnings = subMode ? items.filter((i) => i.dir && i.segs.length === 1 && !byDir.has(i.segs[0])).map((i) => `Thư mục ${i.segs[0]} không có test nào nên bị bỏ qua`) : [];
  return { groups, files, checker, warnings };
}
