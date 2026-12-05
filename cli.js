import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { openDb } from './src/db.js';

const [cmd, username] = process.argv.slice(2);
if (cmd !== 'setter' || !username) {
  console.error('Cách dùng: node cli.js setter <tên đăng nhập>');
  process.exit(1);
}
const db = openDb(process.env.CHAM_DB ?? join(dirname(fileURLToPath(import.meta.url)), 'data', 'cham.db'));
const { changes } = db.prepare('UPDATE users SET setter = 1 WHERE username = ?').run(username.toLowerCase());
if (!changes) {
  console.error(`Không tìm thấy người dùng "${username}"`);
  process.exit(1);
}
console.log(`Đã cấp quyền ra đề cho "${username}"`);
