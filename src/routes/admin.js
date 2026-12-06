import { mkdirSync, writeFileSync, renameSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join, extname } from 'node:path';
import { send, json, redirect, readBody, parseForm, notFound } from '../router.js';
import { readZip } from '../zip.js';
import { parseTestZip } from '../testdata.js';
import { compileChecker, enqueueRejudge, requeue } from '../judge.js';
import { hashPassword } from '../auth.js';
import { renderMarkdown } from '../markdown.js';
import { canViewProblem } from '../access.js';
import { scoreSubmission, maxPoints } from '../scoring.js';
import { adminHome, problemList, contestList, userList, submissionAdmin, problemForm, contestForm, forbidden } from '../views/admin.js';

const TZ = 7 * 3600000; // Asia/Ho_Chi_Minh has no DST
const IMG = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const imgName = (n) => /^[\w.-]+$/.test(n) && extname(n).toLowerCase() in IMG;
const to = (ctx, url, msg, key = 'msg') => redirect(ctx.res, msg ? `${url}${url.includes('?') ? '&' : '?'}${key}=${encodeURIComponent(msg)}` : url, 303);
const problemOf = (ctx) => ctx.db.prepare('SELECT * FROM problems WHERE code=?').get(ctx.params.code);
const dirOf = (ctx, p) => join(ctx.dataDir, 'problems', String(p.id));

// Setters only: anonymous -> login, others -> 403 page.
const gate = (fn) => (ctx) => {
  if (!ctx.user) return redirect(ctx.res, `/login?next=${encodeURIComponent(ctx.req.url)}`);
  if (!ctx.user.setter) return send(ctx.res, 403, forbidden(ctx.user));
  return fn(ctx);
};
const formOf = async (ctx) => parseForm(await readBody(ctx.req, 1_000_000));

const toLocal = (ms) => new Date(ms + TZ).toISOString().slice(0, 16);
const fromLocal = (s) => {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)$/.exec(s);
  return m && Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) - TZ;
};
const intIn = (s, lo, hi) => (/^\d+$/.test(s) && +s >= lo && +s <= hi ? +s : null);

const PER_PAGE = 50;
const fold = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('đ', 'd');
const pageNo = (query) => Math.max(1, parseInt(query.get('page'), 10) || 1);
// shortcut: lists are loaded whole and searched in JS (diacritic-insensitive); fine for a class, move to SQL past ~10k rows
function paged(ctx, rows, text) {
  const q = (ctx.query.get('q') ?? '').trim().slice(0, 100), f = fold(q);
  const hits = f ? rows.filter((r) => fold(text(r)).includes(f)) : rows;
  const pages = Math.max(1, Math.ceil(hits.length / PER_PAGE)), page = Math.min(pages, pageNo(ctx.query));
  return { user: ctx.user, rows: hits.slice((page - 1) * PER_PAGE, page * PER_PAGE), page, pages, q, msg: ctx.query.get('msg'), err: ctx.query.get('err') };
}

const VERDICTS = ['AC', 'WA', 'TLE', 'MLE', 'RE', 'CE', 'IE'];
// /admin/submissions filters -> the values kept in links, and a WHERE over `submissions s`.
function subFilter(query) {
  const get = (k) => (query.get(k) ?? '').trim().slice(0, 40);
  const f = { problem: get('problem').toUpperCase(), user: get('user').toLowerCase(), contest: /^\d+$/.test(get('contest')) ? get('contest') : '', verdict: VERDICTS.includes(get('verdict')) ? get('verdict') : '' };
  const where = ['1'], args = [];
  if (f.problem) { where.push('s.problem_id=(SELECT id FROM problems WHERE code=?)'); args.push(f.problem); }
  if (f.user) { where.push('s.user_id=(SELECT id FROM users WHERE username=?)'); args.push(f.user); }
  if (f.contest) { where.push('s.contest_id=?'); args.push(Number(f.contest)); }
  if (f.verdict) { where.push("s.status='done' AND s.verdict=?"); args.push(f.verdict); }
  return { f, where: where.join(' AND '), args };
}
const subQuery = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v)).toString();

function readProblem(f, edit, groups) {
  const v = { ...f, code: String(f.code ?? '').trim().toUpperCase(), title: String(f.title ?? '').trim() };
  const err = (field, error) => ({ v, err: { field, error } });
  if (!edit && !/^[A-Z0-9_]{2,20}$/.test(v.code)) return err('code', 'Mã bài gồm 2–20 ký tự: chữ in hoa, số hoặc dấu gạch dưới');
  if (!v.title || v.title.length > 200) return err('title', 'Tên bài phải từ 1 đến 200 ký tự');
  const time_ms = intIn(v.time_ms ?? '', 100, 10000), memory_mb = intIn(v.memory_mb ?? '', 16, 1024);
  if (time_ms == null) return err('time_ms', 'Giới hạn thời gian phải từ 100 đến 10000 ms');
  if (memory_mb == null) return err('memory_mb', 'Giới hạn bộ nhớ phải từ 16 đến 1024 MB');
  const points = groups.map((g, i) => (g.sample ? 0 : intIn(String(f[`gp_${i}`] ?? g.points), 0, 1000)));
  if (points.includes(null)) return err('', 'Điểm mỗi nhóm phải là số nguyên từ 0 đến 1000');
  const newGroups = groups.map((g, i) => ({ ...g, points: points[i], note: String(f[`gn_${i}`] ?? g.note).slice(0, 200) }));
  return { v, row: { code: v.code, title: v.title, legend: v.legend ?? '', time_ms, memory_mb, public: f.public ? 1 : 0, groups: JSON.stringify(newGroups) } };
}

function readContest(db, f) {
  const v = { ...f };
  const err = (field, error) => ({ v, err: { field, error } });
  const name = String(f.name ?? '').trim();
  if (!name || name.length > 100) return err('name', 'Tên contest phải từ 1 đến 100 ký tự');
  const start = fromLocal(f.start ?? '');
  if (start == null) return err('start', 'Chọn thời điểm bắt đầu');
  const dur = intIn(f.duration ?? '', 1, 20160);
  if (dur == null) return err('duration', 'Thời lượng phải từ 1 đến 20160 phút');
  const codes = String(f.problems ?? '').split('\n').map((s) => s.trim().toUpperCase()).filter(Boolean);
  if (!codes.length) return err('problems', 'Cần ít nhất một bài tập');
  if (codes.length > 26) return err('problems', 'Một contest có tối đa 26 bài (A–Z)');
  if (new Set(codes).size < codes.length) return err('problems', 'Mỗi bài tập chỉ được xuất hiện một lần');
  const ids = [];
  for (const c of codes) {
    const p = db.prepare('SELECT id, groups FROM problems WHERE code=?').get(c);
    if (!p) return err('problems', `Không có bài tập nào mã ${c}`);
    if (!maxPoints(p.groups)) return err('problems', `Bài ${c} chưa có điểm: hãy tải bộ test và đặt điểm cho các nhóm trước`);
    ids.push(p.id);
  }
  return { v, ids, row: { name, format: f.format === 'ioi' ? 'ioi' : 'icpc', start_at: start, end_at: start + dur * 60000, invite_code: String(f.invite_code ?? '').trim() || null } };
}

function saveContest(db, id, { row, ids }, now) {
  db.exec('BEGIN');
  try {
    if (id) db.prepare('UPDATE contests SET name=?, format=?, start_at=?, end_at=?, invite_code=? WHERE id=?').run(row.name, row.format, row.start_at, row.end_at, row.invite_code, id);
    else id = Number(db.prepare('INSERT INTO contests(name,format,start_at,end_at,invite_code,created_at) VALUES(?,?,?,?,?,?)').run(row.name, row.format, row.start_at, row.end_at, row.invite_code, now).lastInsertRowid);
    db.prepare('DELETE FROM contest_problems WHERE contest_id=?').run(id);
    ids.forEach((pid, i) => db.prepare('INSERT INTO contest_problems(contest_id,problem_id,position) VALUES(?,?,?)').run(id, pid, i));
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  return id;
}

// Writes into tests.new, then swaps; if the swap fails the old tests come back.
export function replaceTests(dir, files) {
  const next = join(dir, 'tests.new'), old = join(dir, 'tests.old'), cur = join(dir, 'tests');
  rmSync(next, { recursive: true, force: true });
  rmSync(old, { recursive: true, force: true });
  for (const f of files) {
    mkdirSync(dirname(join(next, f.path)), { recursive: true });
    writeFileSync(join(next, f.path), f.data);
  }
  try {
    if (existsSync(cur)) renameSync(cur, old);
    renameSync(next, cur);
  } catch (e) {
    if (!existsSync(cur) && existsSync(old)) renameSync(old, cur);
    throw e;
  }
  rmSync(old, { recursive: true, force: true });
}

export function register(router) {
  router.get('/admin', gate((ctx) => {
    const n = (sql) => ctx.db.prepare(`SELECT COUNT(*) n FROM ${sql}`).get().n;
    send(ctx.res, 200, adminHome({ user: ctx.user, counts: { problems: n('problems'), contests: n('contests'), users: n('users'), submissions: n('submissions'),
      pending: n("submissions WHERE status IN ('queued','judging')") } }));
  }));
  router.get('/admin/problems', gate((ctx) => {
    const rows = ctx.db.prepare('SELECT code,title,public,groups FROM problems ORDER BY id DESC').all()
      .map((p) => ({ ...p, tests: JSON.parse(p.groups).reduce((s, g) => s + g.tests, 0) }));
    send(ctx.res, 200, problemList(paged(ctx, rows, (p) => `${p.code} ${p.title}`)));
  }));
  router.get('/admin/contests', gate((ctx) => {
    send(ctx.res, 200, contestList(paged(ctx, ctx.db.prepare('SELECT * FROM contests ORDER BY start_at DESC, id DESC').all(), (c) => c.name)));
  }));
  const users = (ctx, status = 200, err) => {
    const d = paged(ctx, ctx.db.prepare('SELECT id,username,name,setter FROM users ORDER BY id DESC').all(), (u) => `${u.username} ${u.name}`);
    send(ctx.res, status, userList({ ...d, err: err ?? d.err }));
  };
  router.get('/admin/users', gate((ctx) => users(ctx)));

  router.get('/admin/submissions', gate((ctx) => {
    const { db, query } = ctx, { f, where, args } = subFilter(query);
    const count = (extra) => db.prepare(`SELECT COUNT(*) n FROM submissions s WHERE ${extra}${where}`).get(...args).n;
    const total = count(''), pages = Math.max(1, Math.ceil(total / PER_PAGE)), page = Math.min(pages, pageNo(query));
    const rows = db.prepare(`SELECT s.id, s.contest_id, s.lang, s.status, s.verdict, s.score, s.created_at, u.username, u.name, p.code, p.groups, c.name contest
      FROM submissions s JOIN users u ON u.id=s.user_id JOIN problems p ON p.id=s.problem_id LEFT JOIN contests c ON c.id=s.contest_id
      WHERE ${where} ORDER BY s.id DESC LIMIT ? OFFSET ?`).all(...args, PER_PAGE, (page - 1) * PER_PAGE);
    send(ctx.res, 200, submissionAdmin({ user: ctx.user, rows, page, pages, total, done: count("s.status='done' AND "), f, subQuery, now: ctx.now,
      contests: db.prepare('SELECT id, name FROM contests ORDER BY start_at DESC, id DESC').all(), msg: query.get('msg'), err: query.get('err') }));
  }));
  // Back to the list the action was taken from (filters and page rebuilt from the action URL, never a raw redirect).
  const back = (ctx, msg, bad) => {
    const qs = subQuery({ ...subFilter(ctx.query).f, page: pageNo(ctx.query) > 1 ? String(pageNo(ctx.query)) : '' });
    to(ctx, `/admin/submissions${qs ? `?${qs}` : ''}`, msg, bad ? 'err' : 'msg');
  };
  router.post('/admin/submissions/rejudge', gate((ctx) => {
    const { where, args } = subFilter(ctx.query);
    back(ctx, `Đã đưa ${requeue(ctx.db, `id IN (SELECT s.id FROM submissions s WHERE ${where})`, ...args).changes} bài nộp vào hàng chấm lại`);
  }));
  const subAction = (fn) => gate((ctx) => {
    const s = /^\d+$/.test(ctx.params.id) ? ctx.db.prepare('SELECT id, status, contest_id FROM submissions WHERE id=?').get(ctx.params.id) : null;
    return s ? fn(ctx, s) : notFound(ctx.res, ctx.user);
  });
  router.post('/admin/submissions/:id/rejudge', subAction((ctx, s) => {
    if (s.status !== 'done') return back(ctx, `Bài nộp #${s.id} đang chờ hoặc đang chấm, chưa chấm lại được.`, true);
    requeue(ctx.db, 'id=?', s.id);
    back(ctx, `Đã đưa bài nộp #${s.id} vào hàng chấm lại`);
  }));
  // The worker writes a judging row by id until it finishes; deleting it then could let a new submission reuse that id.
  router.post('/admin/submissions/:id/delete', subAction((ctx, s) => {
    if (s.status === 'judging') return back(ctx, `Bài nộp #${s.id} đang được chấm. Hãy xoá sau khi chấm xong.`, true);
    ctx.db.prepare('DELETE FROM submissions WHERE id=?').run(s.id);
    back(ctx, `Đã xoá bài nộp #${s.id}`);
  }));
  router.post('/admin/submissions/:id/uncontest', subAction((ctx, s) => {
    if (!s.contest_id) return back(ctx, `Bài nộp #${s.id} không thuộc contest nào.`, true);
    ctx.db.prepare('UPDATE submissions SET contest_id=NULL WHERE id=?').run(s.id);
    back(ctx, `Đã bỏ bài nộp #${s.id} khỏi contest: giờ nó là bài luyện tập và không còn tính trên bảng điểm`);
  }));

  const showProblem = (ctx, p, status = 200, v, err) => {
    const groups = p ? JSON.parse(p.groups) : [];
    send(ctx.res, status, problemForm({ user: ctx.user, problem: p, v: v ?? { ...p, public: p?.public }, err, groups, msg: ctx.query.get('msg'), warn: ctx.query.getAll('warn') }));
  };
  router.get('/admin/problems/new', gate((ctx) => showProblem(ctx, null, 200, { time_ms: '1000', memory_mb: '256' })));
  router.post('/admin/problems/new', gate(async (ctx) => {
    const r = readProblem(await formOf(ctx), false, []);
    if (!r.err && ctx.db.prepare('SELECT 1 FROM problems WHERE code=?').get(r.row.code)) r.err = { field: 'code', error: 'Mã bài này đã được dùng' };
    if (r.err) return showProblem(ctx, null, 400, r.v, r.err);
    const x = r.row;
    ctx.db.prepare('INSERT INTO problems(code,title,legend,time_ms,memory_mb,public,created_at) VALUES(?,?,?,?,?,?,?)').run(x.code, x.title, x.legend, x.time_ms, x.memory_mb, x.public, ctx.now);
    to(ctx, `/admin/problems/${x.code}`, 'Đã tạo bài tập. Giờ hãy tải bộ test lên.');
  }));
  router.get('/admin/problems/:code', gate((ctx) => { const p = problemOf(ctx); p ? showProblem(ctx, p) : notFound(ctx.res, ctx.user); }));
  router.post('/admin/problems/:code', gate(async (ctx) => {
    const p = problemOf(ctx);
    if (!p) return notFound(ctx.res, ctx.user);
    const r = readProblem({ ...(await formOf(ctx)), code: p.code }, true, JSON.parse(p.groups));
    if (r.err) return showProblem(ctx, p, 400, r.v, r.err);
    const x = r.row, { db } = ctx;
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE problems SET title=?,legend=?,time_ms=?,memory_mb=?,public=?,groups=? WHERE id=?').run(x.title, x.legend, x.time_ms, x.memory_mb, x.public, x.groups, p.id);
      // points may have changed: re-score finished submissions from their stored per-test results
      const groups = JSON.parse(x.groups), upd = db.prepare('UPDATE submissions SET score=?, verdict=? WHERE id=?');
      for (const s of db.prepare("SELECT id, results FROM submissions WHERE problem_id=? AND status='done' AND verdict NOT IN ('CE','IE')").all(p.id)) {
        const { score, verdict } = scoreSubmission(groups, JSON.parse(s.results || '[]'));
        upd.run(score, verdict, s.id);
      }
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    to(ctx, `/admin/problems/${p.code}`, 'Đã lưu thay đổi');
  }));

  router.post('/admin/problems/:code/tests', gate(async (ctx) => {
    const p = problemOf(ctx);
    if (!p) return json(ctx.res, { error: 'Không tìm thấy bài tập' }, 404);
    const body = await readBody(ctx.req, 256 * 1024 * 1024);
    let parsed;
    try { parsed = parseTestZip(readZip(body)); } catch (e) { parsed = { error: e.message }; }
    if (parsed.error) return json(ctx.res, { error: parsed.error }, 400);
    let binary = null;
    if (parsed.checker) {
      const c = await compileChecker(parsed.checker, { spawnRunner: ctx.spawnRunner });
      if (!c.ok) return json(ctx.res, { error: 'Checker không biên dịch được', log: c.log }, 400);
      binary = c.binary;
    }
    const dir = dirOf(ctx, p);
    mkdirSync(dir, { recursive: true });
    replaceTests(dir, parsed.files);
    rmSync(join(dir, 'checker'), { force: true });
    if (binary) writeFileSync(join(dir, 'checker'), binary, { mode: 0o755 });
    const old = JSON.parse(p.groups);
    const groups = parsed.groups.map((g) => { const o = old.find((x) => x.dir === g.dir); return o ? { ...g, points: o.points, note: o.note } : g; });
    ctx.db.prepare('UPDATE problems SET groups=?, has_checker=? WHERE id=?').run(JSON.stringify(groups), binary ? 1 : 0, p.id);
    json(ctx.res, { groups, warnings: parsed.warnings });
  }));

  router.post('/admin/problems/:code/files', gate(async (ctx) => {
    const p = problemOf(ctx), name = ctx.query.get('name') ?? '';
    if (!p) return json(ctx.res, { error: 'Không tìm thấy bài tập' }, 404);
    if (!imgName(name)) return json(ctx.res, { error: 'Tên file chỉ gồm chữ, số, dấu chấm, gạch ngang, gạch dưới và phải có đuôi png, jpg, gif, webp hoặc svg' }, 400);
    const body = await readBody(ctx.req, 5 * 1024 * 1024);
    mkdirSync(join(dirOf(ctx, p), 'files'), { recursive: true });
    writeFileSync(join(dirOf(ctx, p), 'files', name), body);
    json(ctx.res, { url: `/files/${p.code}/${name}` });
  }));
  router.get('/files/:code/:name', (ctx) => {
    const p = problemOf(ctx), { name } = ctx.params;
    const file = p && imgName(name) && canViewProblem(ctx.db, ctx.user, p, ctx.now) ? join(dirOf(ctx, p), 'files', name) : null;
    if (!file || !existsSync(file)) return notFound(ctx.res, ctx.user);
    const headers = { 'content-type': IMG[extname(name).toLowerCase()], 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-cache' };
    if (name.toLowerCase().endsWith('.svg')) headers['content-security-policy'] = 'sandbox';
    ctx.res.writeHead(200, headers);
    ctx.res.end(readFileSync(file));
  });

  router.post('/admin/problems/:code/rejudge', gate((ctx) => {
    const p = problemOf(ctx);
    if (!p) return notFound(ctx.res, ctx.user);
    to(ctx, `/admin/problems/${p.code}`, `Đã đưa ${enqueueRejudge(ctx.db, p.id).changes} bài nộp vào hàng chấm lại`);
  }));

  router.post('/admin/preview', gate(async (ctx) => send(ctx.res, 200, renderMarkdown((await formOf(ctx)).text ?? ''))));

  const showContest = (ctx, c, status, v, err) => send(ctx.res, status, contestForm({ user: ctx.user, contest: c, v, err,
    problems: ctx.db.prepare('SELECT code, title, groups FROM problems ORDER BY code').all().map((p) => ({ code: p.code, title: p.title, pts: maxPoints(p.groups) })) }));
  router.get('/admin/contests/new', gate((ctx) => showContest(ctx, null, 200, { format: 'icpc', duration: '120' })));
  router.get('/admin/contests/:id', gate((ctx) => {
    const c = ctx.db.prepare('SELECT * FROM contests WHERE id=?').get(ctx.params.id);
    if (!c) return notFound(ctx.res, ctx.user);
    const codes = ctx.db.prepare('SELECT p.code FROM contest_problems cp JOIN problems p ON p.id=cp.problem_id WHERE cp.contest_id=? ORDER BY cp.position').all(c.id).map((r) => r.code);
    showContest(ctx, c, 200, { ...c, start: toLocal(c.start_at), duration: String((c.end_at - c.start_at) / 60000), problems: codes.join('\n') });
  }));
  for (const path of ['/admin/contests/new', '/admin/contests/:id']) {
    router.post(path, gate(async (ctx) => {
      const c = ctx.params.id ? ctx.db.prepare('SELECT * FROM contests WHERE id=?').get(ctx.params.id) : null;
      if (ctx.params.id && !c) return notFound(ctx.res, ctx.user);
      const r = readContest(ctx.db, await formOf(ctx));
      if (r.err) return showContest(ctx, c, 400, r.v, r.err);
      saveContest(ctx.db, c?.id, r, ctx.now);
      to(ctx, '/admin/contests', c ? 'Đã lưu contest' : 'Đã tạo contest');
    }));
  }

  router.post('/admin/users/:username/password', gate(async (ctx) => {
    const u = ctx.db.prepare('SELECT id FROM users WHERE username=?').get(ctx.params.username);
    if (!u) return notFound(ctx.res, ctx.user);
    const { password = '' } = await formOf(ctx);
    if (password.length < 6) return users(ctx, 400, 'Mật khẩu phải có ít nhất 6 ký tự');
    ctx.db.prepare('UPDATE users SET pass=? WHERE id=?').run(hashPassword(password), u.id);
    ctx.db.prepare('DELETE FROM sessions WHERE user_id=?').run(u.id);
    to(ctx, '/admin/users', `Đã đặt lại mật khẩu cho ${ctx.params.username}`);
  }));
}
