import { html, raw } from '../html.js';
import { layout } from './layout.js';
import { icon, formatTime } from './components.js';

const wrap = (user, title, body, scripts = []) => layout({ title, active: 'admin', user, body, scripts });
const flash = (msg, bad) => (msg ? html`<p class="flash${bad ? ' bad' : ''}" role="${bad ? 'alert' : 'status'}">${icon(bad ? 'alert' : 'flag')}${msg}</p>` : '');

// control: (id, aria) => html. err = {field, error}.
function fld(name, label, err, control, hint) {
  const bad = err?.field === name;
  const ids = [hint && `hint-${name}`, bad && `err-${name}`].filter(Boolean).join(' ');
  return html`<div class="field">
  <label for="f-${name}">${label}</label>
  ${control(`f-${name}`, html`${ids ? html` aria-describedby="${ids}"` : ''}${bad ? html` aria-invalid="true"` : ''}`)}
  ${hint ? html`<p class="hint" id="hint-${name}">${hint}</p>` : ''}
  ${bad ? html`<p class="field-err" id="err-${name}" role="alert">${icon('alert')}${err.error}</p>` : ''}
</div>`;
}
const text = (name, v, attrs = '') => (id, aria) => html`<input class="input" id="${id}" name="${name}" value="${v[name] ?? ''}"${aria} ${raw(attrs)}>`;

export function adminHome({ user, problems, contests, users, q, msg, err }) {
  return wrap(user, 'Quản trị', html`<div class="page">
  <div class="page-head"><div><h1>Quản trị</h1><p>Bài tập, contest và tài khoản.</p></div>
    <div class="actions"><a class="btn btn-sec" href="/admin/contests/new">Contest mới</a><a class="btn btn-pri" href="/admin/problems/new">Bài tập mới</a></div></div>
  ${flash(msg || err, !!err)}
  <section class="admin-sec" aria-labelledby="h-problems"><h2 id="h-problems">Bài tập</h2>
    ${problems.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>Mã</th><th>Tên bài</th><th class="wide">Hiển thị</th><th class="num">Test</th><th><span class="sr">Liên kết</span></th></tr></thead><tbody>
    ${problems.map((p) => html`<tr><td class="pcode"><a href="/admin/problems/${p.code}">${p.code}</a></td><td>${p.title}</td><td class="meta wide">${p.public ? 'Công khai' : 'Riêng tư'}</td><td class="num">${p.tests}</td>
      <td class="meta"><a class="link" href="/admin/problems/${p.code}">Sửa</a> <a class="link" href="/problems/${p.code}">Xem</a></td></tr>`)}</tbody></table></div>`
    : html`<div class="empty"><p>Chưa có bài tập nào.</p></div>`}
  </section>
  <section class="admin-sec" aria-labelledby="h-contests"><h2 id="h-contests">Contest</h2>
    ${contests.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>Tên</th><th class="wide">Thể thức</th><th>Bắt đầu</th><th class="num wide">Phút</th><th><span class="sr">Liên kết</span></th></tr></thead><tbody>
    ${contests.map((c) => html`<tr><td>${c.name}</td><td class="meta wide">${c.format.toUpperCase()}</td><td class="meta">${formatTime(c.start_at)}</td><td class="num wide">${(c.end_at - c.start_at) / 60000}</td>
      <td class="meta"><a class="link" href="/admin/contests/${c.id}">Sửa</a> <a class="link" href="/contests/${c.id}">Xem</a></td></tr>`)}</tbody></table></div>`
    : html`<div class="empty"><p>Chưa có contest nào.</p></div>`}
  </section>
  <section class="admin-sec" aria-labelledby="h-users"><h2 id="h-users">Người dùng</h2>
    <form class="admin-search" method="get" action="/admin"><label class="sr" for="uq">Tên đăng nhập</label><input class="input" id="uq" type="search" name="q" value="${q}" placeholder="Tìm theo tên đăng nhập" autocomplete="off"><button class="btn btn-sec">Tìm</button></form>
    ${users.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>Tên đăng nhập</th><th>Họ tên</th><th>Đặt lại mật khẩu</th></tr></thead><tbody>
    ${users.map((u) => html`<tr><td class="mono">${u.username}</td><td>${u.name}</td><td><form class="inline-form" method="post" action="/admin/users/${u.username}/password">
      <label class="sr" for="pw-${u.id}">Mật khẩu mới của ${u.username}</label><input class="input" id="pw-${u.id}" name="password" type="password" minlength="6" required autocomplete="new-password" placeholder="Ít nhất 6 ký tự"><button class="btn btn-sec">Đặt lại</button></form></td></tr>`)}</tbody></table></div>`
    : html`<div class="empty"><p>${q ? 'Không có tài khoản nào khớp.' : 'Chưa có tài khoản nào.'}</p></div>`}
  </section>
</div>`);
}

// one markdown editor; "Xem trước" swaps the textarea for the rendered statement in place
const editor = (v) => (id, aria) => html`<div class="md-box"><button class="btn btn-sec btn-sm" type="button" data-preview="${id}" aria-pressed="false" aria-controls="${id}">Xem trước</button>
  <textarea class="input mono" id="${id}" name="legend" rows="22" spellcheck="false"${aria}>${v.legend ?? ''}</textarea><div class="preview prose" hidden></div></div>`;
const MD_HINT = html`Markdown: <span class="mono">## Tiêu đề</span>, <span class="mono">**đậm**</span>, <span class="mono">\`code\`</span>, khối <span class="mono">\`\`\`</span> cho dữ liệu mẫu, <span class="mono">$công thức$</span>, ảnh <span class="mono">![](/files/…)</span>, liên kết <span class="mono">[chữ](https://…)</span>.`;

const groupRows = (groups, v) => groups.map((g, i) => html`<tr><td class="mono">${g.dir}</td><td>${g.label}</td><td class="num">${g.tests}</td>
  <td>${g.sample ? html`<span class="meta">Không tính điểm</span>` : html`<input class="input pts" form="problem-form" name="gp_${i}" type="number" min="0" max="1000" step="1" value="${v[`gp_${i}`] ?? g.points}" aria-label="Điểm của ${g.label}">`}</td>
  <td><input class="input" form="problem-form" name="gn_${i}" maxlength="200" value="${v[`gn_${i}`] ?? g.note}" aria-label="Ghi chú của ${g.label}"></td></tr>`);

// problem: row (edit) or null (new). v: field values; err: {field, error}.
export function problemForm({ user, problem, v, err, groups = [], msg, warn = [] }) {
  const edit = !!problem;
  const total = groups.reduce((s, g) => s + (g.sample ? 0 : Number(v[`gp_${groups.indexOf(g)}`] ?? g.points) || 0), 0);
  return wrap(user, edit ? `Sửa ${problem.code}` : 'Bài tập mới', html`<div class="page">
  <div class="page-head"><div><h1>${edit ? `Sửa bài ${problem.code}` : 'Bài tập mới'}</h1><p><a class="link" href="/admin">${icon('back')}Quản trị</a></p></div></div>
  ${flash(msg)}${err && !err.field ? flash(err.error, true) : ''}
  <form class="form admin-form" id="problem-form" method="post" action="${edit ? `/admin/problems/${problem.code}` : '/admin/problems/new'}" novalidate>
    <div class="grid-2">
      ${fld('code', 'Mã bài', err, (id, a) => html`<input class="input mono" id="${id}" name="code" value="${v.code ?? ''}" maxlength="20" ${edit ? 'readonly' : ''} autocapitalize="characters" spellcheck="false"${a}>`, 'Chữ in hoa, số hoặc dấu gạch dưới, 2–20 ký tự.')}
      ${fld('title', 'Tên bài', err, text('title', v, 'maxlength="200"'))}
    </div>
    ${fld('legend', 'Đề bài', err, editor(v), MD_HINT)}
    <div class="grid-2">
      ${fld('time_ms', 'Giới hạn thời gian (ms)', err, text('time_ms', v, 'type="number" min="100" max="10000" step="1"'), '100–10000')}
      ${fld('memory_mb', 'Giới hạn bộ nhớ (MB)', err, text('memory_mb', v, 'type="number" min="16" max="1024" step="1"'), '16–1024')}
    </div>
    <label class="check"><input type="checkbox" name="public"${v.public ? html` checked` : ''}>Công khai (mọi người đều xem được ngoài contest)</label>
    ${edit ? html`<section class="admin-sec" aria-labelledby="h-tests"><h2 id="h-tests">Bộ test</h2>
      <p class="hint">File zip gồm các thư mục <span class="mono">sample/</span>, <span class="mono">sub1/</span>… chứa cặp <span class="mono">N.in</span>/<span class="mono">N.out</span>, và tùy chọn <span class="mono">checker.cpp</span>. Tải lên sẽ thay toàn bộ test hiện tại.</p>
      <div class="upload"><input class="input" id="zip" type="file" accept=".zip,application/zip" aria-label="File zip bộ test"><button class="btn btn-sec" type="button" id="zip-go">${icon('upload')}Tải lên</button></div>
      <p class="hint" id="zip-status" role="status"></p><pre class="log mono" id="zip-log" hidden></pre>
      ${warn.map((w) => html`<p class="hint warn">${icon('alert')}${w}</p>`)}
      ${groups.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>Thư mục</th><th>Nhóm</th><th class="num">Test</th><th>Điểm</th><th>Ghi chú</th></tr></thead><tbody>${groupRows(groups, v)}</tbody></table></div>
      <p class="total">Tổng điểm: <output id="total" class="sign">${total}</output></p>` : html`<div class="empty"><p>Chưa có bộ test nào.</p></div>`}
    </section>
    <section class="admin-sec" aria-labelledby="h-img"><h2 id="h-img">Ảnh trong đề</h2>
      <div class="upload"><input class="input" id="img" type="file" accept=".png,.jpg,.jpeg,.gif,.webp,.svg" aria-label="Ảnh minh họa"><button class="btn btn-sec" type="button" id="img-go">${icon('upload')}Tải ảnh lên</button></div>
      <p class="hint" id="img-status" role="status">PNG, JPG, GIF, WebP hoặc SVG, tối đa 5 MB. Tên file chỉ gồm chữ, số, dấu chấm, gạch ngang, gạch dưới.</p>
      <input class="input mono" id="img-md" readonly hidden aria-label="Đoạn Markdown để dán vào đề"></section>` : html`<p class="hint">Lưu bài tập trước, sau đó tải bộ test và ảnh lên.</p>`}
    <div class="form-actions"><button class="btn btn-pri">${edit ? 'Lưu thay đổi' : 'Tạo bài tập'}</button></div>
  </form>
  ${edit ? html`<form class="admin-sec rejudge" method="post" action="/admin/problems/${problem.code}/rejudge"><h2>Chấm lại</h2><p class="hint">Đưa mọi bài nộp đã chấm của bài này vào hàng chờ; bài nộp mới của học sinh vẫn được chấm trước.</p><button class="btn btn-sec">${icon('redo')}Chấm lại tất cả</button></form>` : ''}
</div>`, ['/public/js/admin.js']);
}

export function contestForm({ user, contest, v, err }) {
  return wrap(user, contest ? 'Sửa contest' : 'Contest mới', html`<div class="page">
  <div class="page-head"><div><h1>${contest ? 'Sửa contest' : 'Contest mới'}</h1><p><a class="link" href="/admin">${icon('back')}Quản trị</a></p></div></div>
  <form class="form admin-form" method="post" action="${contest ? `/admin/contests/${contest.id}` : '/admin/contests/new'}" novalidate>
    ${fld('name', 'Tên contest', err, text('name', v, 'maxlength="100"'))}
    <fieldset class="field"><legend class="label">Thể thức</legend>
      <div class="radio-row"><label class="check"><input type="radio" name="format" value="icpc"${v.format !== 'ioi' ? html` checked` : ''}>ICPC (số bài giải được, thời gian phạt)</label>
      <label class="check"><input type="radio" name="format" value="ioi"${v.format === 'ioi' ? html` checked` : ''}>IOI (tổng điểm)</label></div></fieldset>
    <div class="grid-2">
      ${fld('start', 'Bắt đầu', err, text('start', v, 'type="datetime-local"'), 'Giờ Việt Nam (UTC+7).')}
      ${fld('duration', 'Thời lượng (phút)', err, text('duration', v, 'type="number" min="1" max="20160" step="1"'))}
    </div>
    ${fld('invite_code', 'Mã mời (tùy chọn)', err, text('invite_code', v, 'maxlength="40" autocomplete="off"'), 'Để trống nếu ai cũng tham gia được.')}
    ${fld('problems', 'Các bài tập', err, (id, a) => html`<textarea class="input mono" id="${id}" name="problems" rows="6" spellcheck="false"${a}>${v.problems ?? ''}</textarea>`, 'Mỗi dòng một mã bài, theo thứ tự A, B, C…')}
    <div class="form-actions"><button class="btn btn-pri">${contest ? 'Lưu thay đổi' : 'Tạo contest'}</button></div>
  </form>
</div>`);
}

export const forbidden = (user) => layout({ title: 'Không có quyền', user, body: html`<div class="page"><div class="empty"><h1>Bạn không có quyền vào trang này</h1><p>Chỉ người ra đề mới dùng được trang quản trị.</p><a class="btn btn-sec" href="/problems">Về danh sách bài tập</a></div></div>` });
