import { html } from '../html.js';

// Minimal shell; Task 6 replaces it with the designed layout.
export function layout({ title, user, nav, body, contestStrip, scripts }) {
  return html`<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · Chấm</title><link rel="stylesheet" href="/public/styles.css"></head>
<body><header><a href="/problems">Chấm</a> ${nav}
${user ? html`<span>${user.name}</span><form method="post" action="/logout"><button>Đăng xuất</button></form>` : html`<a href="/login">Đăng nhập</a>`}
</header>${contestStrip}<main>${body}</main>${scripts}</body></html>`;
}
