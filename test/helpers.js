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
