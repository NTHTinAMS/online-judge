import { html, raw } from '../html.js';
import { layout } from './layout.js';
import { icon, formatTime, timeAgo, pager, verdictChip, langLabel } from './components.js';
import { maxPoints } from '../scoring.js';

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

const TABS = [['problems', 'Bài tập'], ['contests', 'Contest'], ['users', 'Người dùng'], ['submissions', 'Bài nộp']];
const NEW = html`<a class="btn btn-sec" href="/admin/contests/new">Contest mới</a><a class="btn btn-pri" href="/admin/problems/new">Bài tập mới</a>`;
// Every admin list page: section tabs, head, flash, body. cur: a TABS key or null (dashboard).
const shell = ({ user, cur, title, lead, actions = '', msg, err, body, cls = '' }) => wrap(user, title, html`<div class="page${cls}">
  <nav class="tabs admin-tabs" aria-label="Mục quản trị">${TABS.map(([k, label]) => html`<a href="/admin/${k}"${k === cur ? raw(' aria-current="page"') : ''}>${label}</a>`)}</nav>
  <div class="page-head"><div><h1>${title}</h1><p>${lead}</p></div>${actions ? html`<div class="actions">${actions}</div>` : ''}</div>
  ${flash(msg)}${flash(err, true)}
  ${body}
</div>`, ['/public/js/admin.js']);
const search = (path, q, label) => html`<form class="admin-search" method="get" action="${path}" role="search"><label class="sr" for="aq">${label}</label><input class="input" id="aq" type="search" name="q" value="${q}" placeholder="${label}" autocomplete="off"><button class="btn btn-sec">Tìm</button></form>`;
const listOf = ({ rows, page, pages, q }, path, head, row, none) => rows.length
  ? html`<div class="table-wrap"><table class="table"><thead><tr>${head}</tr></thead><tbody>${rows.map(row)}</tbody></table></div>
  ${pager({ page, pages, href: (n) => `${path}?${new URLSearchParams(Object.entries({ q, page: n > 1 ? String(n) : '' }).filter(([, v]) => v))}`.replace(/\?$/, '') })}`
  : html`<div class="empty"><p>${q ? 'Không có kết quả nào khớp.' : none}</p></div>`;

export function adminHome({ user, counts }) {
  const rows = [['problems', 'Bài tập', counts.problems], ['contests', 'Contest', counts.contests], ['users', 'Người dùng', counts.users], ['submissions', 'Bài nộp', counts.submissions]];
  return shell({ user, cur: null, title: 'Quản trị', lead: 'Bài tập, contest, tài khoản và bài nộp.', actions: NEW, body: html`<div class="table-wrap"><table class="table admin-home"><tbody>
    ${rows.map(([k, label, n]) => html`<tr><th scope="row"><a href="/admin/${k}">${label}</a></th><td class="num">${n}</td>
      <td class="meta">${k === 'submissions' && counts.pending ? `${counts.pending} đang chờ hoặc đang chấm` : ''}</td><td class="num"><a class="link" href="/admin/${k}">Xem danh sách</a></td></tr>`)}
  </tbody></table></div>` });
}

export function problemList(d) {
  return shell({ ...d, cur: 'problems', title: 'Bài tập', lead: 'Mới tạo trước. Tìm theo mã hoặc tên bài.', actions: NEW, body: html`${search('/admin/problems', d.q, 'Tìm theo mã hoặc tên bài')}
  ${listOf(d, '/admin/problems', html`<th>Mã</th><th>Tên bài</th><th class="wide">Hiển thị</th><th class="num">Test</th><th><span class="sr">Liên kết</span></th>`,
    (p) => html`<tr><td class="pcode"><a href="/admin/problems/${p.code}">${p.code}</a></td><td>${p.title}</td><td class="meta wide">${p.public ? 'Công khai' : 'Riêng tư'}</td><td class="num">${p.tests}</td>
      <td class="meta"><a class="link" href="/admin/problems/${p.code}">Sửa</a><a class="link" href="/problems/${p.code}">Xem</a><a class="link" href="/admin/submissions?problem=${p.code}">Bài nộp</a></td></tr>`,
    'Chưa có bài tập nào.')}` });
}

export function contestList(d) {
  return shell({ ...d, cur: 'contests', title: 'Contest', lead: 'Mới nhất trước. Tìm theo tên contest.', actions: NEW, body: html`${search('/admin/contests', d.q, 'Tìm theo tên contest')}
  ${listOf(d, '/admin/contests', html`<th>Tên</th><th class="wide">Thể thức</th><th>Bắt đầu</th><th class="num wide">Phút</th><th><span class="sr">Liên kết</span></th>`,
    (c) => html`<tr><td>${c.name}</td><td class="meta wide">${c.format.toUpperCase()}</td><td class="meta">${formatTime(c.start_at)}</td><td class="num wide">${(c.end_at - c.start_at) / 60000}</td>
      <td class="meta"><a class="link" href="/admin/contests/${c.id}">Sửa</a><a class="link" href="/contests/${c.id}">Xem</a><a class="link" href="/admin/submissions?contest=${c.id}">Bài nộp</a></td></tr>`,
    'Chưa có contest nào.')}` });
}

export function userList(d) {
  return shell({ ...d, cur: 'users', title: 'Người dùng', lead: 'Mới đăng ký trước. Tìm theo tên đăng nhập hoặc họ tên.', body: html`${search('/admin/users', d.q, 'Tìm theo tên đăng nhập hoặc họ tên')}
  ${listOf(d, '/admin/users', html`<th>Tên đăng nhập</th><th>Họ tên</th><th class="wide">Vai trò</th><th>Đặt lại mật khẩu</th><th><span class="sr">Liên kết</span></th>`,
    (u) => html`<tr><td class="mono">${u.username}</td><td>${u.name}</td><td class="meta wide">${u.setter ? 'Người ra đề' : 'Học sinh'}</td><td><form class="inline-form" method="post" action="/admin/users/${u.username}/password">
      <label class="sr" for="pw-${u.id}">Mật khẩu mới của ${u.username}</label><input class="input" id="pw-${u.id}" name="password" type="password" minlength="6" required autocomplete="new-password" placeholder="Ít nhất 6 ký tự"><button class="btn btn-sec">Đặt lại</button></form></td>
      <td class="meta"><a class="link" href="/admin/submissions?user=${u.username}">Bài nộp</a></td></tr>`,
    'Chưa có tài khoản nào.')}` });
}

const VERDICT_OPTS = [['AC', 'Chấp nhận'], ['WA', 'Sai kết quả'], ['TLE', 'Quá thời gian'], ['MLE', 'Quá bộ nhớ'], ['RE', 'Lỗi khi chạy'], ['CE', 'Lỗi biên dịch'], ['IE', 'Lỗi hệ thống']];
const opt = (value, label, cur) => html`<option value="${value}"${String(cur) === String(value) ? raw(' selected') : ''}>${label}</option>`;
// f: the active filters; subQuery(o) -> query string. done: finished rows matching f (what bulk rejudge touches).
export function submissionAdmin({ user, rows, page, pages, total, done, f, subQuery, contests, msg, err, now }) {
  const filtered = Object.values(f).some(Boolean);
  const qs = subQuery(f), here = subQuery({ ...f, page: page > 1 ? String(page) : '' });
  const act = (id, a) => `/admin/submissions/${id}/${a}${here ? `?${here}` : ''}`;
  const bulk = html`<form method="post" action="/admin/submissions/rejudge${qs ? `?${qs}` : ''}" data-confirm="Chấm lại ${done} bài nộp đã chấm${filtered ? ' khớp bộ lọc' : ''}? Kết quả cũ bị xoá; bài nộp mới của học sinh vẫn được chấm trước.">
    <button class="btn btn-sec"${done ? '' : raw(' disabled')}>${icon('redo')}Chấm lại tất cả theo bộ lọc (${done})</button></form>`;
  return shell({ user, cur: 'submissions', title: 'Bài nộp', msg, err, actions: bulk, cls: ' page-wide',
    lead: `${total} bài nộp${filtered ? ' khớp bộ lọc' : ''}, mới nhất trước.`, body: html`<form class="admin-filter" method="get" action="/admin/submissions" aria-label="Lọc bài nộp">
    <div class="field"><label for="sf-problem">Mã bài</label><input class="input" id="sf-problem" name="problem" value="${f.problem}" autocomplete="off" spellcheck="false"></div>
    <div class="field"><label for="sf-user">Tên đăng nhập</label><input class="input" id="sf-user" name="user" value="${f.user}" autocomplete="off" spellcheck="false"></div>
    <div class="field"><label for="sf-contest">Contest</label><select class="input" id="sf-contest" name="contest">${opt('', 'Tất cả', f.contest)}${contests.map((c) => opt(c.id, c.name, f.contest))}</select></div>
    <div class="field"><label for="sf-verdict">Kết quả</label><select class="input" id="sf-verdict" name="verdict">${opt('', 'Tất cả', f.verdict)}${VERDICT_OPTS.map(([v, l]) => opt(v, `${v} · ${l}`, f.verdict))}</select></div>
    <div class="form-actions"><button class="btn btn-sec">Lọc</button>${filtered ? html`<a class="link" href="/admin/submissions">Bỏ lọc</a>` : ''}</div>
  </form>
  ${rows.length ? html`<div class="table-wrap"><table class="table asubs"><thead><tr><th>#</th><th class="wide">Lúc nộp</th><th>Người nộp</th><th>Bài</th><th class="wide">Contest</th><th class="wide">Ngôn ngữ</th><th>Kết quả</th><th class="num">Điểm</th><th>Thao tác</th></tr></thead><tbody>
  ${rows.map((s) => html`<tr><td><a href="/submissions/${s.id}">#${s.id}</a></td>
    <td class="meta wide"><time datetime="${new Date(s.created_at).toISOString()}" title="${formatTime(s.created_at)}">${timeAgo(s.created_at, now)}</time></td>
    <td><a href="/users/${s.username}">${s.name}</a></td><td class="pcode"><a href="/problems/${s.code}">${s.code}</a></td>
    <td class="wide cname">${s.contest_id ? html`<a href="/contests/${s.contest_id}" title="${s.contest}">${s.contest}</a>` : html`<span class="meta">Luyện tập</span>`}</td>
    <td class="meta wide">${langLabel(s.lang)}</td><td>${verdictChip(s)}</td>
    <td class="num">${s.status === 'done' ? html`${s.score ?? 0}<span class="meta"> / ${maxPoints(s.groups)}</span>` : '—'}</td>
    <td><form class="row-actions" method="post" action="${act(s.id, 'rejudge')}">
      ${s.status === 'done' ? html`<button class="btn btn-sec btn-sm" formaction="${act(s.id, 'rejudge')}" data-confirm="Chấm lại bài nộp #${s.id} của ${s.username}? Kết quả cũ sẽ bị thay.">Chấm lại</button>` : ''}
      ${s.contest_id ? html`<button class="btn btn-sec btn-sm" formaction="${act(s.id, 'uncontest')}" data-confirm="Bỏ bài nộp #${s.id} khỏi contest ${s.contest}? Nó thành bài luyện tập và không còn tính trên bảng điểm.">Bỏ khỏi contest</button>` : ''}
      ${s.status !== 'judging' ? html`<button class="btn btn-sec btn-sm" formaction="${act(s.id, 'delete')}" data-confirm="Xoá bài nộp #${s.id} của ${s.username}? Không khôi phục được.">Xoá</button>` : ''}
    </form></td></tr>`)}
  </tbody></table></div>
  ${pager({ page, pages, href: (n) => { const q = subQuery({ ...f, page: n > 1 ? String(n) : '' }); return `/admin/submissions${q ? `?${q}` : ''}`; } })}`
  : html`<div class="empty"><p>${filtered ? 'Không có bài nộp nào khớp bộ lọc.' : 'Chưa có bài nộp nào.'}</p></div>`}` });
}

// one markdown editor; "Xem trước" swaps the textarea for the rendered statement in place
const editor = (v) => (id, aria) => html`<div class="md-box"><button class="btn btn-sec btn-sm" type="button" data-preview="${id}" aria-pressed="false" aria-controls="${id}">Xem trước</button>
  <textarea class="input mono" id="${id}" name="legend" rows="22" spellcheck="false"${aria}>${v.legend ?? ''}</textarea><div class="preview prose" hidden></div></div>`;
const MD_HINT = html`Markdown: <span class="mono">## Tiêu đề</span>, <span class="mono">**đậm**</span>, <span class="mono">\`code\`</span>, khối <span class="mono">\`\`\`</span> cho code hoặc văn bản giữ nguyên (phần Ví dụ tự lấy từ thư mục <span class="mono">sample/</span> trong zip), <span class="mono">$công thức$</span>, ảnh <span class="mono">![](/files/…)</span>, liên kết <span class="mono">[chữ](https://…)</span>.`;

const groupRows = (groups, v) => groups.map((g, i) => html`<tr><td class="mono">${g.dir}</td><td>${g.label}${g.batch === false ? html`<span class="meta"> · tính điểm từng test</span>` : ''}</td><td class="num">${g.tests}</td>
  <td>${g.sample ? html`<span class="meta">Không tính điểm</span>` : html`<input class="input pts" form="problem-form" name="gp_${i}" type="number" min="0" max="1000" step="1" value="${v[`gp_${i}`] ?? g.points}" aria-label="Điểm của ${g.label}">`}</td>
  <td><input class="input" form="problem-form" name="gn_${i}" maxlength="200" value="${v[`gn_${i}`] ?? g.note}" aria-label="Ghi chú của ${g.label}"></td></tr>`);

// problem: row (edit) or null (new). v: field values; err: {field, error}.
export function problemForm({ user, problem, v, err, groups = [], msg, warn = [] }) {
  const edit = !!problem;
  const total = groups.reduce((s, g) => s + (g.sample ? 0 : Number(v[`gp_${groups.indexOf(g)}`] ?? g.points) || 0), 0);
  return wrap(user, edit ? `Sửa ${problem.code}` : 'Bài tập mới', html`<div class="page">
  <div class="page-head"><div><h1>${edit ? `Sửa bài ${problem.code}` : 'Bài tập mới'}</h1><p><a class="link" href="/admin/problems">${icon('back')}Bài tập</a></p></div></div>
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
      <ul class="hint zip-hint">
        <li><b>Chấm theo subtask:</b> chia test vào các thư mục <span class="mono">sub1/</span>, <span class="mono">sub2/</span>… Subtask chỉ được điểm khi đúng hết test của nó; sai một test thì các test sau trong subtask được bỏ qua.</li>
        <li><b>Chấm từng test</b> (zip không có thư mục <span class="mono">sub…</span>): quét cả zip, ghép mỗi file <span class="mono">.in</span>/<span class="mono">.inp</span> với file <span class="mono">.out</span> cùng tên, xếp đúng kiểu nào cũng được (<span class="mono">1.in</span>, <span class="mono">test01/01.inp</span>, <span class="mono">Test1/BAI.INP</span>…). Chỉ cần đặt điểm tổng: đúng bao nhiêu % số test thì được bấy nhiêu % điểm.</li>
        <li>Thư mục <span class="mono">sample/</span> (tùy chọn) là ví dụ, không tính điểm; <span class="mono">checker.cpp</span> (tùy chọn) đặt ở gốc. Tải lên sẽ thay toàn bộ test hiện tại.</li>
      </ul>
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

// problems: every problem as {code, title, pts}, for the picker public/js/admin.js builds over the textarea.
export function contestForm({ user, contest, v, err, problems = [] }) {
  return wrap(user, contest ? 'Sửa contest' : 'Contest mới', html`<div class="page">
  <div class="page-head"><div><h1>${contest ? 'Sửa contest' : 'Contest mới'}</h1><p><a class="link" href="/admin/contests">${icon('back')}Contest</a></p></div></div>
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
    ${fld('problems', 'Các bài tập', err, (id, a) => html`<textarea class="input mono" id="${id}" name="problems" rows="6" spellcheck="false" data-picker="${JSON.stringify(problems)}"${a}>${v.problems ?? ''}</textarea>`, 'Mỗi dòng một mã bài, theo thứ tự A, B, C…')}
    <div class="form-actions"><button class="btn btn-pri">${contest ? 'Lưu thay đổi' : 'Tạo contest'}</button></div>
  </form>
</div>`, ['/public/js/admin.js']);
}

export const forbidden = (user) => layout({ title: 'Không có quyền', user, body: html`<div class="page"><div class="empty"><h1>Bạn không có quyền vào trang này</h1><p>Chỉ người ra đề mới dùng được trang quản trị.</p><a class="btn btn-sec" href="/problems">Về danh sách bài tập</a></div></div>` });
