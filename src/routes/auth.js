import { html } from '../html.js';
import { layout } from '../views/layout.js';
import { send, redirect, readBody, parseForm } from '../router.js';
import { register as signUp, login, createSession, destroySession, sidFromRequest } from '../auth.js';

const COOKIE = 'HttpOnly; SameSite=Lax; Path=/';
const page = (ctx, title, error, fields) => send(ctx.res, 200, layout({
  title, user: ctx.user,
  body: html`<h1>${title}</h1>${error && html`<p role="alert">${error}</p>`}
<form method="post">${fields}<button>${title}</button></form>`,
}));
const field = (name, label, type = 'text') => html`<label>${label} <input name="${name}" type="${type}" required></label>`;

export function register(router) {
  router.get('/', ({ res }) => redirect(res, '/problems'));

  const loginForm = (ctx, error) => page(ctx, 'Đăng nhập', error, [field('username', 'Tên đăng nhập'), field('password', 'Mật khẩu', 'password')]);
  const signupForm = (ctx, error) => page(ctx, 'Đăng ký', error, [field('username', 'Tên đăng nhập'), field('name', 'Họ tên'), field('password', 'Mật khẩu', 'password')]);
  router.get('/login', (ctx) => loginForm(ctx));
  router.get('/register', (ctx) => signupForm(ctx));

  const start = (ctx, user) => {
    ctx.res.setHeader('set-cookie', `sid=${createSession(ctx.db, user.id)}; ${COOKIE}; Max-Age=2592000`);
    redirect(ctx.res, '/problems', 303);
  };
  router.post('/login', async (ctx) => {
    const f = parseForm(await readBody(ctx.req, 10_000));
    const user = login(ctx.db, f.username, f.password);
    user ? start(ctx, user) : loginForm(ctx, 'Sai tên đăng nhập hoặc mật khẩu');
  });
  router.post('/register', async (ctx) => {
    const { user, error } = signUp(ctx.db, parseForm(await readBody(ctx.req, 10_000)));
    user ? start(ctx, user) : signupForm(ctx, error);
  });
  router.post('/logout', (ctx) => {
    const sid = sidFromRequest(ctx.req);
    if (sid) destroySession(ctx.db, sid);
    ctx.res.setHeader('set-cookie', `sid=; ${COOKIE}; Max-Age=0`);
    redirect(ctx.res, '/login', 303);
  });
}
