import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdirSync, readFileSync } from 'node:fs';
import { openDb } from './src/db.js';

const root = dirname(fileURLToPath(import.meta.url));
const [cmd, username] = process.argv.slice(2);
if (!(cmd === 'setter' && username) && cmd !== 'demo') {
  console.error('Cách dùng:\n  node cli.js setter <tên đăng nhập>   cấp quyền ra đề\n  node cli.js demo                     nạp bài mẫu CAPDOI');
  process.exit(1);
}
const db = openDb(process.env.CHAM_DB ?? join(root, 'data', 'cham.db'));

if (cmd === 'demo') {
  if (db.prepare('SELECT 1 FROM problems WHERE code=?').get('CAPDOI')) {
    console.log('Bài CAPDOI đã có sẵn, không nạp lại. Xem tại /problems/CAPDOI');
    process.exit(0);
  }
  // loaded lazily: the admin module pulls in the whole web layer, which `setter` does not need
  const [{ readZip }, { parseTestZip }, { replaceTests }] = await Promise.all([import('./src/zip.js'), import('./src/testdata.js'), import('./src/routes/admin.js')]);
  const dir = join(root, 'demo', 'CAPDOI');
  const parsed = parseTestZip(readZip(readFileSync(join(dir, 'tests.zip'))));
  if (parsed.error) { console.error(parsed.error); process.exit(1); }
  const points = { sub1: 40, sub2: 60 };
  const notes = { sub1: '$n \\le 10^3$ và $a_i \\ge 0$' }; // an empty note renders as "Không có ràng buộc gì thêm."
  const groups = parsed.groups.map((g) => ({ ...g, points: points[g.dir] ?? 0, note: notes[g.dir] ?? '' }));
  const id = Number(db.prepare('INSERT INTO problems(code,title,legend,time_ms,memory_mb,public,groups,created_at) VALUES(?,?,?,?,?,?,?,?)')
    .run('CAPDOI', 'Cặp đôi tiết kiệm', readFileSync(join(dir, 'statement.md'), 'utf8'), 1000, 256, 1, JSON.stringify(groups), Date.now()).lastInsertRowid);
  const pdir = join(process.env.CHAM_DATA ?? join(root, 'data'), 'problems', String(id));
  try {
    mkdirSync(pdir, { recursive: true });
    replaceTests(pdir, parsed.files);
  } catch (e) {
    db.prepare('DELETE FROM problems WHERE id=?').run(id); // no half-seeded problem: a re-run must start clean
    throw e;
  }
  console.log('Đã nạp bài "Cặp đôi tiết kiệm" (CAPDOI, 100 điểm). Mở /problems/CAPDOI để thử nộp bài.');
} else {
  const { changes } = db.prepare('UPDATE users SET setter = 1 WHERE username = ?').run(username.toLowerCase());
  if (!changes) {
    console.error(`Không tìm thấy người dùng "${username}"`);
    process.exit(1);
  }
  console.log(`Đã cấp quyền ra đề cho "${username}"`);
}
