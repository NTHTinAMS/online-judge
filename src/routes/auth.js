import { html } from '../html.js';
import { layout } from '../views/layout.js';
import { icon } from '../views/components.js';
import { send, redirect, readBody, parseForm } from '../router.js';
import { register as signUp, login, createSession, destroySession, sidFromRequest } from '../auth.js';

const COOKIE = 'HttpOnly; SameSite=Lax; Path=/';
// Same-site path only: no "//host", no "/\host" (browsers read it as //); printable ASCII only
// (control chars and non-ASCII would make writeHead throw after the session cookie is set).
const safeNext = (n) => (typeof n === 'string' && /^\/(?![/\\])[\x20-\x5b\x5d-\x7e]*$/.test(n) ? n : null);
const withNext = (path, next) => (next ? `${path}?next=${encodeURIComponent(next)}` : path);

// spec: [name, label, {type, hint, autocomplete, ...attrs}]; err = {field, error}
function field([name, label, opt], values, err) {
  const bad = err?.field === name;
  const hint = !bad && opt.hint; // the error restates the rule, so it replaces the hint
  const ids = [hint && `hint-${name}`, bad && `err-${name}`].filter(Boolean).join(' ');
  return html`<div class="field">
  <label for="f-${name}">${label}</label>
  <input class="input" id="f-${name}" name="${name}" type="${opt.type ?? 'text'}" autocomplete="${opt.autocomplete}" required${opt.extra ?? ''}${name === 'password' ? '' : html` value="${values[name] ?? ''}"`}${ids ? html` aria-describedby="${ids}"` : ''}${bad ? html` aria-invalid="true"` : ''}>
  ${hint ? html`<p class="hint" id="hint-${name}">${hint}</p>` : ''}
  ${bad ? html`<p class="field-err" id="err-${name}" role="alert">${icon('alert')}${err.error}</p>` : ''}
</div>`;
}

const USER = ['username', 'Tên đăng nhập', { autocomplete: 'username', extra: html` maxlength="20" autocapitalize="none" spellcheck="false"` }];
const FORMS = {
  login: { title: 'Đăng nhập', lead: 'Đăng nhập để nộp bài và xem kết quả chấm.', fields: [USER, ['password', 'Mật khẩu', { type: 'password', autocomplete: 'current-password' }]],
    alt: (next) => html`Chưa có tài khoản? <a class="link" href="${withNext('/register', next)}">Đăng ký</a>` },
  register: { title: 'Đăng ký', lead: 'Tạo tài khoản để nộp bài và tham gia contest.',
    fields: [
      [USER[0], USER[1], { ...USER[2], hint: '3–20 ký tự: chữ thường, số hoặc dấu gạch dưới.' }],
      ['name', 'Họ tên', { autocomplete: 'name', extra: html` maxlength="60"` }],
      ['password', 'Mật khẩu', { type: 'password', autocomplete: 'new-password', hint: 'Ít nhất 6 ký tự.', extra: html` minlength="6"` }],
    ],
    alt: (next) => html`Đã có tài khoản? <a class="link" href="${withNext('/login', next)}">Đăng nhập</a>` },
};

function page(ctx, kind, values = {}, err = null) {
  const f = FORMS[kind];
  const next = safeNext(ctx.query.get('next'));
  send(ctx.res, 200, layout({
    title: f.title, user: ctx.user,
    body: html`<div class="auth">
  <h1>${f.title}</h1>
  <p class="lead">${f.lead}</p>
  <form method="post" action="${withNext('/' + kind, next)}" novalidate>
    ${f.fields.map((spec) => field(spec, values, err))}
    <button class="btn btn-pri">${f.title}</button>
  </form>
  <p class="auth-alt">${f.alt(next)}</p>
</div>`,
  }));
}

export function register(router) {
  router.get('/', ({ res }) => redirect(res, '/problems'));
  // already signed in: skip the form and go where the form would have sent them
  const form = (kind) => (ctx) => (ctx.user ? redirect(ctx.res, safeNext(ctx.query.get('next')) ?? '/problems') : page(ctx, kind));
  router.get('/login', form('login'));
  router.get('/register', form('register'));

  const start = (ctx, user) => {
    ctx.res.setHeader('set-cookie', `sid=${createSession(ctx.db, user.id)}; ${COOKIE}; Max-Age=2592000`);
    redirect(ctx.res, safeNext(ctx.query.get('next')) ?? '/problems', 303);
  };
  router.post('/login', async (ctx) => {
    const f = parseForm(await readBody(ctx.req, 10_000));
    const user = login(ctx.db, f.username, f.password);
    user ? start(ctx, user) : page(ctx, 'login', f, { field: 'password', error: 'Sai tên đăng nhập hoặc mật khẩu' });
  });
  router.post('/register', async (ctx) => {
    const f = parseForm(await readBody(ctx.req, 10_000));
    const { user, error, field: bad } = signUp(ctx.db, f);
    user ? start(ctx, user) : page(ctx, 'register', f, { field: bad, error });
  });
  router.post('/logout', (ctx) => {
    const sid = sidFromRequest(ctx.req);
    if (sid) destroySession(ctx.db, sid);
    ctx.res.setHeader('set-cookie', `sid=; ${COOKIE}; Max-Age=0`);
    redirect(ctx.res, '/login', 303);
  });
}
