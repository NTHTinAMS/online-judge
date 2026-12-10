import { html, raw } from '../html.js';
import { layout } from './layout.js';
import { icon, emptyState, langLabel } from './components.js';
import { renderMarkdown } from '../markdown.js';
import { resultPanel } from './network.js';

export const LANGS = ['cpp17', 'cpp20', 'py3'];

// best: viewer's best done score (null = no finished submission)
function mine(p) {
  if (p.best == null) return html`<span class="meta" aria-hidden="true">—</span><span class="sr">Chưa nộp</span>`;
  if (!p.max) return html`<span class="meta">Đã nộp</span>`; // points not set yet: 0 / 0 is not a failure
  if (p.best === p.max) return html`<span class="vchip ok"><span class="sign">AC</span>Đã giải</span>`;
  return html`<span class="vchip ${p.best > 0 ? 'part' : 'bad'}">${p.best} / ${p.max} điểm</span>`;
}

// problems: [{code, title, max, solved, best}]
export function problemList({ user, problems, q }) {
  return layout({ title: 'Bài tập', user, active: 'problems', body: html`<div class="page">
  <div class="page-head"><div><h1>Bài tập</h1><p>${q ? `Kết quả tìm “${q}”` : `${problems.length} bài`}</p></div>
    <form class="admin-search" method="get" action="/problems" role="search"><label class="sr" for="pq">Tìm bài</label><input class="input" id="pq" type="search" name="q" value="${q}" placeholder="Tên bài hoặc mã" autocomplete="off"><button class="btn btn-sec">Tìm</button></form></div>
  ${problems.length ? html`<div class="table-wrap"><table class="table plist"><thead><tr><th>Mã</th><th>Tên bài</th><th class="num wide">Điểm</th><th class="num">Đã giải</th>${user ? html`<th>Của bạn</th>` : ''}</tr></thead><tbody>
  ${problems.map((p) => html`<tr><td class="pcode meta"><a href="/problems/${p.code}">${p.code}</a></td><td><a class="pname" href="/problems/${p.code}">${p.title}</a></td><td class="num wide">${p.max}</td><td class="num">${p.solved}</td>${user ? html`<td>${mine(p)}</td>` : ''}</tr>`)}
  </tbody></table></div>`
  : q ? html`<div class="empty"><p>Không có bài nào khớp “${q}”.</p><a class="btn btn-sec" href="/problems">Xem tất cả bài tập</a></div>`
    : emptyState('Chưa có bài tập nào được công khai.')}
</div>` });
}

// one-line markdown (math in subtask notes) without its <p> wrapper
const inlineMd = (s) => raw(String(renderMarkdown(s)).replace(/^<p>|<\/p>$/g, ''));
const seconds = (ms) => `${(ms / 1000).toLocaleString('vi-VN')} giây`;

// problem: row; samples: [{in, out}]; stats: {solved, tried}; sub: viewer's latest submission or null;
// contest: {contest, letter, strip} when opened from a contest.
export function problemPage({ user, problem, samples, stats, sub, contest = null }) {
  const groups = JSON.parse(problem.groups);
  const max = groups.reduce((s, g) => s + g.points, 0);
  const subtasks = groups.filter((g) => !g.sample);
  const here = contest ? `/contests/${contest.contest.id}/problem/${contest.letter}` : `/problems/${problem.code}`;
  const lang = sub?.lang ?? 'cpp17';
  const body = html`<div class="problem">
  <article class="statement">
    <div class="crumb">${contest ? html`<a href="/contests/${contest.contest.id}">${contest.contest.name}</a> / Bài ${contest.letter}` : html`<a href="/problems">Bài tập</a> / ${problem.code}`}</div>
    <div class="title-row"><h1>${contest ? html`<span>${contest.letter}. </span>` : ''}${problem.title}</h1></div>
    <div class="limits">
      <span>Thời gian<b>${seconds(problem.time_ms)}</b></span><span>Bộ nhớ<b>${problem.memory_mb} MB</b></span><span>Điểm<b>${max}</b></span><span>Ngôn ngữ<b>C++, Python 3</b></span>${user ? html`<span>Đã giải<b>${stats.solved} / ${stats.tried}</b></span>` : ''}
    </div>
    <div class="prose">
      ${renderMarkdown(problem.legend)}
      ${samples.length ? html`<h2>Ví dụ</h2><div class="samples">${samples.map((s, i) => html`<div class="sample"><div><h3>Input ${i + 1}</h3><pre>${s.in}</pre></div><div><h3>Output ${i + 1}</h3><pre>${s.out}</pre></div></div>`)}</div>` : ''}
      ${subtasks.length ? html`<h2>${subtasks.some((g) => g.batch !== false) ? 'Subtask' : 'Cách tính điểm'}</h2><div class="subtasks">${subtasks.map((g) => html`<div><b>${g.label}</b><span>${g.points} điểm</span><span>${g.note ? inlineMd(g.note) : g.batch === false ? 'Đúng bao nhiêu % số test thì được bấy nhiêu % điểm.' : 'Không có ràng buộc gì thêm.'}</span></div>`)}</div>` : ''}
    </div>
  </article>

  <section class="workbench" aria-label="Viết và nộp bài"${user ? html` data-code="${problem.code}"` : ''}>
    ${user ? html`<div class="split" role="separator" aria-orientation="vertical" aria-valuemin="30" aria-valuemax="70" tabindex="0" aria-label="Kéo để đổi độ rộng"></div>` : ''}
    <div class="ed-bar">
      <label class="select"><span class="sr">Ngôn ngữ</span><select id="lang"${user ? '' : html` disabled`}>${LANGS.map((l) => html`<option value="${l}"${l === lang ? html` selected` : ''}>${langLabel(l)}</option>`)}</select>${icon('down')}</label>
      ${user ? html`<label class="btn btn-ghost file-btn">${icon('upload')}Tải file lên<input class="sr" type="file" id="file" accept=".cpp,.cc,.cxx,.h,.py,.txt"></label>`
        : html`<button class="btn btn-ghost" type="button" disabled>${icon('upload')}Tải file lên</button>`}
      <span class="ed-file" id="ed-file" aria-live="polite"></span>
    </div>
    ${user ? html`<div class="code editor"><pre class="gutter" aria-hidden="true">1</pre><div class="ed-area"><pre class="ed-hl" aria-hidden="true"></pre><textarea id="src" aria-label="Mã nguồn" aria-describedby="ed-keys" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off">${sub?.source ?? ''}</textarea></div></div>
    <div class="ed-grip" role="separator" aria-orientation="horizontal" tabindex="0" aria-label="Kéo để đổi chiều cao ô soạn thảo"></div>
    <p class="sr" id="ed-keys">Phím Tab chèn 4 dấu cách; nhấn Esc rồi Tab để rời ô soạn thảo. Ctrl Enter để nộp bài.</p>`
      : html`<pre class="code" aria-label="Mã nguồn (chỉ đọc)"><code><span class="l"><span class="cm">// Đăng nhập để viết code và nộp bài.</span></span><span class="l"><span class="cm">// Bạn vẫn đọc được toàn bộ đề bài khi chưa đăng nhập.</span></span></code></pre>`}
    ${user ? html`<details class="runbox"><summary>Chạy thử</summary>
      <label class="sr" for="run-in">Input tự nhập</label><textarea class="input" id="run-in" rows="4" spellcheck="false" placeholder="Nhập input để chạy thử…"></textarea>
      <div class="run-btns">${samples.length ? html`<button class="btn btn-sec" type="button" id="run-samples">Chạy ${samples.length} ví dụ</button>` : ''}<button class="btn btn-sec" type="button" id="run-custom">Chạy input này</button></div>
      <div class="run-out" id="run-out" role="status"></div>
    </details>` : ''}
    <div class="ed-actions">
      ${user ? html`<span class="ed-hint" id="ed-msg" role="status">Nộp nhiều lần cũng được, điểm lấy lần cao nhất.</span>
      <button class="btn btn-pri" type="button" id="submit">Nộp bài <kbd>Ctrl ↵</kbd></button>`
        : html`<a class="btn btn-pri" href="/login?next=${encodeURIComponent(here)}">${icon('login')}Đăng nhập để nộp</a>`}
    </div>
    ${resultPanel(problem, sub, user)}
    <p class="sr" role="status" id="judge-say"></p>
  </section>
</div>`;
  return layout({ title: contest ? `${contest.letter}. ${problem.title}` : problem.title, user, active: contest ? 'contests' : 'problems', body,
    contestStrip: contest?.strip, scripts: [user && '/public/js/problem.js', contest && '/public/js/contest.js'].filter(Boolean) });
}
