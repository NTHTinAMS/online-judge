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
