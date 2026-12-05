import { html } from '../html.js';
import { ICONS, icon, initials } from './components.js';

const NAV = [['problems', '/problems', 'Bài tập'], ['submissions', '/submissions', 'Bài nộp'], ['contests', '/contests', 'Contest'], ['ranking', '/ranking', 'Bảng xếp hạng']];
const cur = (on) => (on ? html` aria-current="page"` : '');

// active: 'problems'|'submissions'|'contests'|'ranking'|'admin'|null. contestStrip adds body.in-contest.
export function layout({ title, user, active = null, body, contestStrip, scripts = [], bodyClass = '' }) {
  const cls = [bodyClass, contestStrip && 'in-contest'].filter(Boolean).join(' ');
  return html`<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · Chấm</title>
<script>try{var t=localStorage.getItem('cham:theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}</script>
<link rel="stylesheet" href="/public/css/fonts.css">
<link rel="stylesheet" href="/public/vendor/katex/katex.min.css">
<link rel="stylesheet" href="/public/css/app.css">
<script src="/public/js/app.js" defer></script>${scripts.map((s) => html`
<script src="${s}" defer></script>`)}
</head>
<body${cls ? html` class="${cls}"` : ''}>
${ICONS}
<a class="skip-link" href="#main">Bỏ qua đến nội dung</a>
<header class="top">
  <a class="brand" href="/problems" aria-label="Chấm, trang chủ"><span class="brand-ring" aria-hidden="true"></span><b>Chấm</b></a>
  <div class="menu" id="menu">
    <nav class="nav" aria-label="Chính">${NAV.map(([key, href, label]) => html`<a href="${href}"${cur(active === key)}>${label}</a>`)}</nav>
    ${user?.setter ? html`<a class="nav-admin" href="/admin"${cur(active === 'admin')}>Quản trị</a>` : ''}
    <form class="search" role="search" action="/problems" method="get">${icon('search')}<input type="search" name="q" placeholder="Tìm bài theo tên hoặc mã" aria-label="Tìm bài theo tên hoặc mã" autocomplete="off"><kbd aria-hidden="true">/</kbd></form>
  </div>
  <div class="top-right">
    <button class="btn btn-ghost btn-icon theme-btn" type="button" aria-label="Giao diện: theo hệ thống" title="Giao diện: theo hệ thống">${icon('system', 'i-sys')}${icon('sun', 'i-light')}${icon('moon', 'i-dark')}</button>
    ${user ? html`<a class="avatar" href="/users/${user.username}" title="${user.name}" aria-label="Trang cá nhân: ${user.name}">${initials(user.name)}</a>
    <form class="logout" method="post" action="/logout"><button class="btn btn-ghost btn-icon" aria-label="Đăng xuất" title="Đăng xuất">${icon('logout')}</button></form>`
    : html`<a class="btn btn-ghost" href="/login">Đăng nhập</a><a class="btn btn-sec signup" href="/register">Đăng ký</a>`}
    <button class="btn btn-ghost btn-icon menu-btn" type="button" aria-controls="menu" aria-expanded="false" aria-label="Mở menu">${icon('menu')}</button>
  </div>
</header>
${contestStrip}
<main id="main">${body}</main>
</body></html>`;
}
