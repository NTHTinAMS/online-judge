import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { connect } from 'node:net';
import http from 'node:http';
import { Router } from '../src/router.js';
import { html, raw } from '../src/html.js';
import { hashPassword, verifyPassword, register } from '../src/auth.js';
import { openDb } from '../src/db.js';
import { startTestServer } from './helpers.js';

test('html escapes interpolations', () => {
  assert.equal(String(html`<p>${'<script>&"'}</p>`), '<p>&lt;script&gt;&amp;&quot;</p>');
  assert.equal(String(html`${raw('<b>')}`), '<b>');
  const inner = html`<i>${'<'}</i>`;
  assert.equal(String(html`<p>${inner}</p>`), '<p><i>&lt;</i></p>');
  assert.equal(String(html`${['<', html`<b>`]}`), '&lt;<b>');
  assert.equal(String(html`[${null}${undefined}${false}]`), '[]');
});

test('password hash round-trip', () => {
  const h = hashPassword('secret1');
  assert.match(h, /^scrypt\$[0-9a-f]+\$[0-9a-f]+$/);
  assert.equal(verifyPassword('secret1', h), true);
  assert.equal(verifyPassword('secret2', h), false);
  assert.notEqual(h, hashPassword('secret1'));
});

test('register validates', () => {
  const db = openDb(':memory:');
  assert.ok(register(db, { username: 'AB', name: 'x', password: 'secret1' }).error);
  assert.equal(register(db, { username: 'Minh_Anh', name: 'Minh', password: 'secret1' }).user.username, 'minh_anh');
  assert.equal(db.prepare('SELECT username FROM users').get().username, 'minh_anh');
  assert.equal(register(db, { username: 'minh_anh', name: 'x', password: 'secret1' }).error, 'Tên đăng nhập đã có người dùng');
  assert.ok(register(db, { username: 'abc', name: 'x', password: '12345' }).error);
  assert.ok(register(db, { username: 'abc', name: '', password: 'secret1' }).error);
});

const form = (o) => ({ method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o) });

test('session cookie flow', async () => {
  const t = await startTestServer();
  try {
    let res = await fetch(t.url + '/register', form({ username: 'an', name: 'An', password: 'secret1' }));
    assert.equal(res.status, 200); // invalid username -> form re-rendered
    res = await fetch(t.url + '/register', form({ username: 'an_01', name: 'An', password: 'secret1' }));
    assert.equal(res.status, 303);
    const sc = res.headers.get('set-cookie');
    assert.match(sc, /^sid=[0-9a-f]+;.*HttpOnly/);
    assert.match(sc, /SameSite=Lax/);
    const cookie = sc.split(';')[0];
    res = await fetch(t.url + '/', { redirect: 'manual', headers: { cookie } });
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), '/problems');
    res = await fetch(t.url + '/logout', { ...form({}), headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' } });
    assert.equal(res.status, 303);
    assert.equal(t.db.prepare('SELECT COUNT(*) n FROM sessions').get().n, 0);
    res = await fetch(t.url + '/login', form({ username: 'an_01', password: 'secret1' }));
    assert.equal(res.status, 303);
    assert.match(res.headers.get('set-cookie'), /^sid=/);
  } finally { await t.close(); }
});

test('cross-origin POST rejected', async () => {
  const t = await startTestServer();
  try {
    const f = form({ username: 'x', password: 'y' });
    f.headers.origin = 'http://evil.test';
    assert.equal((await fetch(t.url + '/login', f)).status, 403);
  } finally { await t.close(); }
});

test('static files', async () => {
  const t = await startTestServer();
  try {
    const res = await fetch(t.url + '/public/../server.js');
    assert.equal(res.status, 404);
    assert.equal((await fetch(t.url + '/public/%2e%2e/server.js')).status, 404);
    assert.equal((await fetch(t.url + '/nope')).status, 404);
  } finally { await t.close(); }
});

test('cli setter', async () => {
  const t = await startTestServer();
  try {
    t.signup('teacher');
    const env = { ...process.env, CHAM_DB: join(t.dataDir, 'cham.db') };
    execFileSync('node', ['cli.js', 'setter', 'teacher'], { env });
    assert.equal(t.db.prepare("SELECT setter FROM users WHERE username='teacher'").get().setter, 1);
    assert.throws(() => execFileSync('node', ['cli.js', 'setter', 'ghost'], { env, stdio: 'pipe' }));
  } finally { await t.close(); }
});

test('malformed request targets do not crash the server', async () => {
  const t = await startTestServer();
  try {
    const raw = (target) => new Promise((ok) => {
      const s = connect(new URL(t.url).port, '127.0.0.1', () => s.write(`GET ${target} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`));
      let out = '';
      s.on('data', (d) => (out += d)).on('close', () => ok(out.split(' ')[1]));
    });
    assert.equal(await raw('//['), '400');
    assert.equal(await raw('/public/%E0%A4%A'), '404');
    assert.equal((await fetch(t.url + '/login')).status, 200);
  } finally { await t.close(); }
});

test('malformed percent-escape in a route param is 400', async () => {
  const router = new Router();
  router.get('/p/:code', () => assert.fail('must not run'));
  const srv = http.createServer((req, res) => router.handle(req, res, {}));
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    assert.equal((await fetch(`http://127.0.0.1:${srv.address().port}/p/%E0%A4%A`)).status, 400);
  } finally { srv.closeAllConnections(); srv.close(); }
});

test('layout: assets, nav, escaped name', async () => {
  const t = await startTestServer();
  try {
    let page = await (await fetch(t.url + '/login')).text();
    assert.match(page, /<html lang="vi"/);
    assert.ok(page.includes('<link rel="stylesheet" href="/public/css/app.css"'));
    assert.ok(page.includes('<link rel="stylesheet" href="/public/css/fonts.css"'));
    assert.ok(page.includes('<link rel="stylesheet" href="/public/vendor/katex/katex.min.css"'));
    const nav = /<nav class="nav"[^>]*>([\s\S]*?)<\/nav>/.exec(page)[1];
    assert.deepEqual([...nav.matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map((m) => m[1]), ['Bài tập', 'Bài nộp', 'Contest', 'Bảng xếp hạng']);
    assert.match(page, /href="\/register"/);
    const { user } = register(t.db, { username: 'xss_1', name: '<b>x</b>', password: 'secret1' });
    t.db.prepare('UPDATE users SET setter = 1 WHERE id = ?').run(user.id);
    const cookie = `sid=${(await import('../src/auth.js')).createSession(t.db, user.id)}`;
    page = await (await fetch(t.url + '/login', { headers: { cookie } })).text();
    assert.ok(page.includes('&lt;b&gt;x&lt;/b&gt;'));
    assert.ok(!page.includes('<b>x</b>'));
    assert.match(page, /href="\/admin"[^>]*>Quản trị</);
    const fonts = await (await fetch(t.url + '/public/css/fonts.css')).text();
    const urls = [...fonts.matchAll(/url\((\/public\/fonts\/[^)]+\.woff2)\)/g)].map((m) => m[1]);
    assert.equal(urls.length, 27);
    for (const u of urls) assert.equal((await fetch(t.url + u)).status, 200, u);
    assert.equal((await fetch(t.url + '/public/vendor/katex/katex.min.css')).status, 200);
    assert.equal((await fetch(t.url + '/public/js/app.js')).status, 200);
    const css = await (await fetch(t.url + '/public/css/app.css')).text();
    assert.ok(css.length > 1000);
    assert.ok(!css.includes('mockbar') && !css.includes('#s-') && !css.includes('#t-'));
  } finally { await t.close(); }
});

test('auth pages keep values, describe errors, honour safe ?next=', async () => {
  const t = await startTestServer();
  try {
    let res = await fetch(t.url + '/register?next=/problems/A', form({ username: 'ab', name: 'Lan <i>', password: 'secret1' }));
    let page = await res.text();
    assert.match(page, /value="ab"/);
    assert.match(page, /value="Lan &lt;i&gt;"/);
    assert.match(page, /aria-describedby="[^"]*err-username/);
    assert.match(page, /id="err-username"[^>]*>(<svg[^]*?<\/svg>)?Tên đăng nhập gồm/);
    assert.match(page, /aria-invalid="true"/);
    res = await fetch(t.url + '/register?next=/problems/A', form({ username: 'lan_1', name: 'Lan', password: 'secret1' }));
    assert.equal(res.headers.get('location'), '/problems/A');
    // signed in: the forms step aside, still honouring a safe ?next=
    const signedIn = { headers: { cookie: res.headers.get('set-cookie').split(';')[0] }, redirect: 'manual' };
    assert.equal((await fetch(t.url + '/login?next=/problems/A', signedIn)).headers.get('location'), '/problems/A');
    assert.equal((await fetch(t.url + '/register?next=//evil.test', signedIn)).headers.get('location'), '/problems');
    res = await fetch(t.url + '/login?next=//evil.test', form({ username: 'lan_1', password: 'secret1' }));
    assert.equal(res.headers.get('location'), '/problems');
    res = await fetch(t.url + '/login?next=' + encodeURIComponent('/\\evil.test'), form({ username: 'lan_1', password: 'secret1' }));
    assert.equal(res.headers.get('location'), '/problems');
    page = await (await fetch(t.url + '/login?next=/x', form({ username: 'lan_1', password: 'nope00' }))).text();
    assert.match(page, /role="alert"[^>]*>(<svg[^]*?<\/svg>)?Sai tên đăng nhập hoặc mật khẩu/);
    assert.ok(!page.includes('value="nope00"'));
    assert.match(page, /value="lan_1"/);
    assert.match(page, /action="\/login\?next=%2Fx"/);
  } finally { await t.close(); }
});

test('skip link class does not collide with .skip test states', async () => {
  const t = await startTestServer();
  try {
    const page = await (await fetch(t.url + '/login')).text();
    assert.match(page, /<a class="skip-link" href="#main">/);
    assert.ok(!page.includes('class="skip"'));
  } finally { await t.close(); }
});

test('non-ASCII ?next= falls back to /problems with a valid Location', async () => {
  const t = await startTestServer();
  try {
    t.signup('lan_2');
    const res = await fetch(t.url + '/login?next=/problems/%C4%91', form({ username: 'lan_2', password: 'secret1' }));
    assert.equal(res.status, 303);
    assert.equal(res.headers.get('location'), '/problems');
  } finally { await t.close(); }
});

test('static files revalidate: no-cache + Last-Modified, 304 on If-Modified-Since', async () => {
  const t = await startTestServer();
  try {
    const res = await fetch(t.url + '/public/css/app.css');
    assert.equal(res.headers.get('cache-control'), 'no-cache');
    const lm = res.headers.get('last-modified');
    assert.ok(lm);
    const again = await fetch(t.url + '/public/css/app.css', { headers: { 'if-modified-since': lm } });
    assert.equal(again.status, 304);
    assert.equal(await again.text(), '');
    const old = await fetch(t.url + '/public/css/app.css', { headers: { 'if-modified-since': new Date(0).toUTCString() } });
    assert.equal(old.status, 200);
  } finally { await t.close(); }
});
