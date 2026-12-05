import { readFileSync, statSync } from 'node:fs';
import { resolve, sep, extname } from 'node:path';
import { html } from './html.js';
import { layout } from './views/layout.js';
import { userFromRequest as userFromReq } from './auth.js';

const TYPES = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.webp': 'image/webp' };

export function send(res, status, body, type = 'text/html; charset=utf-8') {
  res.writeHead(status, { 'content-type': type });
  res.end(String(body));
}
export const json = (res, obj, status = 200) => send(res, status, JSON.stringify(obj), 'application/json; charset=utf-8');
export function redirect(res, url, status = 302) {
  res.writeHead(status, { location: url });
  res.end();
}

export function readBody(req, limitBytes) {
  return new Promise((ok, fail) => {
    const chunks = [];
    let n = 0;
    req.on('data', (c) => {
      n += c.length;
      if (n > limitBytes) { fail({ status: 413 }); req.resume(); } else chunks.push(c);
    });
    req.on('end', () => ok(Buffer.concat(chunks)));
    req.on('error', fail);
  });
}
export const parseForm = (buf) => Object.fromEntries(new URLSearchParams(buf.toString('utf8')));

// no-cache + Last-Modified: browsers revalidate every load, so an update never serves stale CSS/JS.
export function serveStatic(res, rootDir, urlPath, req) {
  let p;
  try { p = decodeURIComponent(urlPath); } catch { return notFound(res); }
  const root = resolve(rootDir);
  const file = resolve(root, '.' + p);
  if (p.includes('\0') || p.split(/[\\/]/).includes('..') || !file.startsWith(root + sep)) return notFound(res);
  try {
    const st = statSync(file);
    if (!st.isFile()) return notFound(res);
    const mtime = Math.floor(st.mtimeMs / 1000) * 1000; // HTTP dates have 1 s resolution
    const headers = { 'cache-control': 'no-cache', 'last-modified': new Date(mtime).toUTCString() };
    if (Date.parse(req?.headers['if-modified-since'] ?? '') >= mtime) { res.writeHead(304, headers); return res.end(); }
    const body = readFileSync(file); // before writeHead: a failed read must still be able to send the 404
    res.writeHead(200, { ...headers, 'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream' });
    res.end(body);
  } catch { notFound(res); }
}

export function notFound(res, user = null) {
  send(res, 404, layout({ title: 'Không tìm thấy', user, body: html`<div class="page"><div class="empty"><h1>Không tìm thấy trang này</h1><p>Đường dẫn có thể đã sai, hoặc bạn chưa có quyền xem trang này.</p><a class="btn btn-sec" href="/problems">Về danh sách bài tập</a></div></div>` }));
}

export class Router {
  routes = [];
  get(pattern, fn) { this.routes.push(['GET', pattern.split('/'), fn]); }
  post(pattern, fn) { this.routes.push(['POST', pattern.split('/'), fn]); }

  async handle(req, res, ctxBase) {
    let user = null;
    try {
      const url = new URL(req.url, 'http://x');
      user = ctxBase.db ? userFromReq(ctxBase.db, req) : null;
      if (req.method === 'POST' && req.headers.origin) {
        let ok = false;
        try { ok = new URL(req.headers.origin).host === req.headers.host; } catch {}
        if (!ok) return send(res, 403, 'Forbidden', 'text/plain; charset=utf-8');
      }
      const segs = url.pathname.split('/');
      for (const [method, pat, fn] of this.routes) {
        if (method !== req.method || pat.length !== segs.length) continue;
        const params = {};
        if (!pat.every((p, i) => p[0] === ':' ? (params[p.slice(1)] = decodeURIComponent(segs[i])) !== '' : p === segs[i])) continue;
        return await fn({ ...ctxBase, req, res, params, query: url.searchParams, user, now: Date.now() });
      }
      notFound(res, user);
    } catch (e) {
      if (res.headersSent) return res.destroy();
      if (e instanceof URIError || e?.code === 'ERR_INVALID_URL') return send(res, 400, 'Yêu cầu không hợp lệ', 'text/plain; charset=utf-8');
      if (e?.status === 413) return send(res, 413, 'Nội dung quá lớn', 'text/plain; charset=utf-8');
      console.error(e);
      send(res, 500, 'Lỗi máy chủ', 'text/plain; charset=utf-8');
    }
  }
}
