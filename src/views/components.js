import { html, raw } from '../html.js';

// One sprite per page (emitted by layout); use icon('name') anywhere.
export const ICONS = raw(`<svg width="0" height="0" style="position:absolute" aria-hidden="true">
<symbol id="i-arrow" viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6"/></symbol>
<symbol id="i-back" viewBox="0 0 24 24"><path d="M19 12H5m6 6-6-6 6-6"/></symbol>
<symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></symbol>
<symbol id="i-copy" viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></symbol>
<symbol id="i-down" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></symbol>
<symbol id="i-up" viewBox="0 0 24 24"><path d="m6 15 6-6 6 6"/></symbol>
<symbol id="i-x" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></symbol>
<symbol id="i-flag" viewBox="0 0 24 24"><path d="M5 21V4m0 0h11l-2 4 2 4H5"/></symbol>
<symbol id="i-lock" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></symbol>
<symbol id="i-login" viewBox="0 0 24 24"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4"/></symbol>
<symbol id="i-logout" viewBox="0 0 24 24"><path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3M15 17l5-5-5-5M20 12H9"/></symbol>
<symbol id="i-menu" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></symbol>
<symbol id="i-redo" viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/></symbol>
<symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></symbol>
<symbol id="i-upload" viewBox="0 0 24 24"><path d="M12 15V4m0 0-4 4m4-4 4 4M5 20h14"/></symbol>
<symbol id="i-alert" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 8v4.5M12 16h.01"/></symbol>
<symbol id="i-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/></symbol>
<symbol id="i-moon" viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></symbol>
<symbol id="i-system" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></symbol>
</svg>`);
export const icon = (name, cls = '') => html`<svg class="i ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

const LABELS = { AC: 'Chấp nhận', WA: 'Sai kết quả', TLE: 'Quá thời gian', MLE: 'Quá bộ nhớ', RE: 'Lỗi khi chạy', CE: 'Lỗi biên dịch', IE: 'Lỗi hệ thống', SK: 'Bỏ qua', queued: 'Đang chờ', judging: 'Đang chấm' };
export const verdictLabel = (v) => LABELS[v] ?? String(v ?? '');

export const langLabel = (lang) => ({ cpp17: 'C++17', cpp20: 'C++20', py3: 'Python 3' })[lang] ?? String(lang);

// sub: {status, verdict, score}. Partial = a non-AC verdict that still earned points.
// where: optional tail such as " ở test ví dụ 2" or " test 3 / 8".
export function verdictChip(sub, where = '') {
  if (sub.status !== 'done') {
    return html`<span class="vchip run">${sub.status === 'judging' ? html`<span class="pulse-dot" aria-hidden="true"></span>` : ''}${verdictLabel(sub.status)}${where}</span>`;
  }
  const v = sub.verdict;
  if (v === 'AC') return html`<span class="vchip ok"><span class="sign">AC</span>${verdictLabel(v)}</span>`;
  if (sub.score > 0) return html`<span class="vchip part"><span class="sign">${v}</span>Đúng một phần · ${verdictLabel(v).toLowerCase()}${where}</span>`;
  return html`<span class="vchip bad"><span class="sign">${v}</span>${verdictLabel(v)}${where}</span>`;
}

const parts = (ms) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
}).formatToParts(ms).map((p) => [p.type, p.value]));
// "14:05 05/12/2026" in Vietnam time.
export function formatTime(ms) {
  const p = parts(ms);
  return `${p.hour}:${p.minute} ${p.day}/${p.month}/${p.year}`;
}
export function timeAgo(ms, now = Date.now()) {
  const s = Math.max(0, Math.floor((now - ms) / 1000));
  if (s < 60) return 'vừa xong';
  if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
  if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} ngày trước`;
  return formatTime(ms);
}
// "hh:mm:ss" for a duration; hours grow past 24.
export const clock = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
};

export function initials(name) {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  return words.slice(-2).map((w) => Array.from(w)[0]).join('').toUpperCase();
}

// href: (n) => url. Renders nothing for a single page.
export function pager({ page, pages, href }) {
  if (pages <= 1) return html``;
  const nums = [...new Set([1, page - 2, page - 1, page, page + 1, page + 2, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const items = nums.map((n, i) => html`${i && n - nums[i - 1] > 1 ? html`<span class="gap" aria-hidden="true">…</span>` : ''}${n === page
    ? html`<span aria-current="page">${n}</span>`
    : html`<a href="${href(n)}" aria-label="Trang ${n}">${n}</a>`}`);
  return html`<nav class="pager" aria-label="Phân trang">${page > 1 ? html`<a href="${href(page - 1)}" class="step">${icon('back')}Trước</a>` : ''}${items}${page < pages ? html`<a href="${href(page + 1)}" class="step">Sau${icon('arrow')}</a>` : ''}</nav>`;
}

export const emptyState = (text, action) => html`<div class="empty"><p>${text}</p>${action ? html`<a class="btn btn-pri" href="${action.href}">${action.label}</a>` : ''}</div>`;

// contestBoard cell -> strip status. Judging wins; ICPC: wrong attempts on a tried stop;
// IOI: points, and a partial score is 'part' (amber), not 'tried' (wrong).
export const stripState = (c) => !c ? undefined
  : c.judging || c.kind === 'judging' ? { state: 'pend' }
  : c.kind === 'score' ? { state: c.max > 0 && c.score === c.max ? 'solved' : c.score > 0 ? 'part' : 'tried', n: c.score }
  : c.kind === 'tried' ? { state: 'tried', n: c.wrong } : { state: 'solved' };

// contest: row; problems: [{letter}]; statuses: {[letter]: {state: 'solved'|'part'|'tried'|'pend'|'none', n?}}
// n = wrong attempts (ICPC) or points (IOI). The clock carries data-start/data-end/data-now for public/js/contest.js.
export function contestStrip({ contest, problems, statuses = {}, currentLetter = null, now = Date.now() }) {
  const ioi = contest.format === 'ioi';
  const phase = now < contest.start_at ? 'upcoming' : now < contest.end_at ? 'running' : 'ended';
  const label = ({ state = 'none', n } = {}) => ({
    solved: ioi && n != null ? `${n} điểm` : 'Đã giải',
    tried: ioi ? `${n ?? 0} điểm` : `Sai ${n ?? 0} lần`,
    part: `${n ?? 0} điểm`,
    pend: 'Đang chấm',
  })[state] ?? 'Chưa nộp';
  const stops = problems.map(({ letter }) => {
    const st = statuses[letter] ?? {};
    const here = letter === currentLetter;
    const text = here ? `${letter} · Bài đang xem${st.state && st.state !== 'none' ? ` · ${label(st)}` : ''}` : `${letter} · ${label(st)}`;
    const cls = here ? 'here' : st.state && st.state !== 'none' ? st.state : '';
    return html`<li class="cstop${cls ? ' ' + cls : ''}"><a href="/contests/${contest.id}/problem/${letter}"${here ? raw(' aria-current="page"') : ''} aria-label="${text}" title="${text}"${!here && (st.state === 'tried' || st.state === 'part') ? html` data-n="${st.n ?? 0}"` : ''}>${letter}</a></li>`;
  });
  const clockBody = phase === 'running' ? html`${icon('clock')}Còn lại <b>${clock(contest.end_at - now)}</b>`
    : phase === 'upcoming' ? html`${icon('clock')}Bắt đầu sau <b>${clock(contest.start_at - now)}</b>`
    : html`${icon('flag')}Đã kết thúc <b>${formatTime(contest.end_at)}</b>`;
  const region = { upcoming: 'Contest sắp diễn ra', running: 'Contest đang diễn ra', ended: 'Contest đã kết thúc' }[phase];
  return html`<div class="contest" role="region" aria-label="${region}">
  <div class="contest-name"><a href="/contests/${contest.id}"><b>${contest.name}</b></a><span class="sign">${ioi ? 'IOI' : 'ICPC'}</span></div>
  ${problems.length ? html`<ol class="cline" aria-label="Các bài trong contest">${stops}</ol>` : ''}
  <div class="contest-clock" data-start="${contest.start_at}" data-end="${contest.end_at}" data-now="${now}">${clockBody}</div>
</div>`;
}
