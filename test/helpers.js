import zlib from 'node:zlib';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from '../src/db.js';
import { createServer } from '../server.js';
import { register, createSession } from '../src/auth.js';

export async function startTestServer({ spawnRunner } = {}) {
  const dataDir = mkdtempSync(join(tmpdir(), 'cham-'));
  const db = openDb(join(dataDir, 'cham.db'));
  const server = createServer({ db, dataDir, spawnRunner });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    url, db, dataDir,
    async close() {
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
      db.close();
      rmSync(dataDir, { recursive: true, force: true });
    },
    signup(username, { setter = false } = {}) {
      const { user, error } = register(db, { username, name: username, password: 'secret1' });
      if (error) throw new Error(error);
      if (setter) db.prepare('UPDATE users SET setter = 1 WHERE id = ?').run(user.id);
      return `sid=${createSession(db, user.id)}`;
    },
  };
}

const crc32 = (b) => { let c, crc = ~0; for (const x of b) { c = (crc ^ x) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; crc = (crc >>> 8) ^ c; } return ~crc >>> 0; };
// files: [name, string|Buffer, stored?]; names ending in '/' are directories.
export function makeZip(files) {
  const locals = [], cds = []; let off = 0;
  for (const [name, content, stored] of files) {
    const data = Buffer.from(content ?? ''), n = Buffer.from(name);
    const comp = stored ? data : zlib.deflateRawSync(data), method = stored ? 0 : 8;
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(crc32(data), 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(crc32(data), 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(n.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, n, comp); cds.push(ch, n); off += 30 + n.length + comp.length;
  }
  const cd = Buffer.concat(cds), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}
