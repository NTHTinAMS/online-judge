import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';

const DAY = 86400000;

export function hashPassword(pw) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString('hex')}$${scryptSync(pw, salt, 64).toString('hex')}`;
}

export function verifyPassword(pw, stored) {
  const [alg, salt, hash] = String(stored).split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const want = Buffer.from(hash, 'hex');
  // shortcut: scryptSync blocks the event loop ~50ms per login and there is no rate limit; move to async scrypt + per-IP limit if exposed beyond the class LAN
  const got = scryptSync(pw, Buffer.from(salt, 'hex'), want.length);
  return timingSafeEqual(got, want);
}

export function createSession(db, userId) {
  const token = randomBytes(24).toString('hex');
  db.prepare('INSERT INTO sessions(token, user_id, expires_at) VALUES (?,?,?)').run(token, userId, Date.now() + 30 * DAY);
  return token;
}

export function sidFromRequest(req) {
  return /(?:^|;\s*)sid=([0-9a-f]+)/.exec(req.headers.cookie ?? '')?.[1] ?? null;
}

export function userFromRequest(db, req) {
  const sid = sidFromRequest(req);
  if (!sid) return null;
  return db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?').get(sid, Date.now()) ?? null;
}

export function destroySession(db, token) {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function register(db, { username, name, password }) {
  username = String(username ?? '').trim().toLowerCase();
  name = String(name ?? '').trim();
  password = String(password ?? '');
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return { field: 'username', error: 'Tên đăng nhập gồm 3–20 ký tự: chữ thường, số hoặc dấu gạch dưới' };
  if (name.length < 1 || name.length > 60) return { field: 'name', error: 'Họ tên phải từ 1 đến 60 ký tự' };
  if (password.length < 6) return { field: 'password', error: 'Mật khẩu phải có ít nhất 6 ký tự' };
  if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) return { field: 'username', error: 'Tên đăng nhập đã có người dùng' };
  const id = db.prepare('INSERT INTO users(username, name, pass, created_at) VALUES (?,?,?,?)').run(username, name, hashPassword(password), Date.now()).lastInsertRowid;
  return { user: db.prepare('SELECT * FROM users WHERE id = ?').get(id) };
}

export function login(db, username, password) {
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(String(username ?? '').trim().toLowerCase());
  return user && verifyPassword(String(password ?? ''), user.pass) ? user : null;
}
