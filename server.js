import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Router, serveStatic } from './src/router.js';
import { openDb } from './src/db.js';
import { requeueStuck, startWorker, spawnRunner, removeStaleContainers } from './src/judge.js';
import * as authRoutes from './src/routes/auth.js';
import * as adminRoutes from './src/routes/admin.js';
import * as problemRoutes from './src/routes/problems.js';
import * as submissionRoutes from './src/routes/submissions.js';
import * as userRoutes from './src/routes/users.js';
import * as contestRoutes from './src/routes/contests.js';

const root = dirname(fileURLToPath(import.meta.url));
// Later tasks append their route modules here.
const ROUTE_MODULES = [authRoutes, adminRoutes, problemRoutes, submissionRoutes, userRoutes, contestRoutes];

export function createServer({ db, dataDir, spawnRunner }) {
  const router = new Router();
  for (const m of ROUTE_MODULES) m.register(router);
  return http.createServer((req, res) => {
    let pathname;
    try { pathname = new URL(req.url, 'http://x').pathname; } catch { res.writeHead(400).end(); return; }
    if (req.method === 'GET' && pathname.startsWith('/public/')) return serveStatic(res, join(root, 'public'), pathname.slice('/public'.length), req);
    router.handle(req, res, { db, dataDir, spawnRunner });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dataDir = process.env.CHAM_DATA ?? join(root, 'data');
  const db = openDb(process.env.CHAM_DB ?? join(root, 'data', 'cham.db'));
  const server = createServer({ db, dataDir, spawnRunner });
  // remove leftovers first: started after the worker, `docker ps` could catch and kill the new judge container
  removeStaleContainers().then(() => {
    requeueStuck(db);
    startWorker(db, { dataDir, spawnRunner });
  });
  server.listen(Number(process.env.PORT ?? 3000), () => console.log(`Chấm: http://localhost:${server.address().port}`));
}
