import { html, raw } from '../html.js';
import { layout } from './layout.js';
import { icon, formatTime, initials, emptyState } from './components.js';

const fmt = (c) => (c.format === 'ioi' ? 'IOI' : 'ICPC');
const STATE = { running: 'Đang diễn ra', upcoming: 'Sắp diễn ra', ended: 'Đã kết thúc' };
// "13:30–16:30, 05/12/2026", or both full times when the contest spans days.
function when(c) {
  const a = formatTime(c.start_at), b = formatTime(c.end_at);
  return a.slice(6) === b.slice(6) ? `${a.slice(0, 5)}–${b.slice(0, 5)}, ${a.slice(6)}` : `${a} – ${b}`;
}
function duration(c) {
  const m = Math.round((c.end_at - c.start_at) / 60000);
  return m < 60 ? `${m} phút` : `${Math.floor(m / 60)} giờ${m % 60 ? ` ${m % 60} phút` : ''}`;
}
const facts = (d) => html`${fmt(d.c)} · ${d.problems.length} bài · <b>${d.board.rows.length}</b> thí sinh · ${when(d.c)}`;

// contests: rows with n (participants), joined (0/1), state; newest start first.
export function contestList({ user, contests }) {
  const action = (c) => (c.state === 'ended' ? html`<a class="link" href="/contests/${c.id}/scoreboard">Bảng xếp hạng</a>`
    : c.joined ? html`<a class="btn ${c.state === 'running' ? 'btn-pri' : 'btn-sec'} btn-sm" href="/contests/${c.id}">${c.state === 'running' ? 'Vào thi' : 'Xem'}</a>`
    : html`<a class="btn btn-sec btn-sm" href="/contests/${c.id}">Tham gia</a>`);
  const section = (state) => {
    const rows = contests.filter((c) => c.state === state);
    if (state === 'upcoming') rows.reverse(); // soonest first
    return rows.length ? html`<section aria-labelledby="h-${state}">
  <div class="section-h"><h2 id="h-${state}">${STATE[state]}</h2><span>${rows.length} contest</span></div>
  <div class="table-wrap"><table class="table clist"><thead><tr><th>Tên</th><th class="wide fmt">Thể thức</th><th class="wide at">Bắt đầu</th><th class="wide dur">Thời lượng</th><th class="num n">Thí sinh</th><th class="wide state">Trạng thái</th><th class="act"><span class="sr">Thao tác</span></th></tr></thead><tbody>
  ${rows.map((c) => html`<tr><td><a class="pname" href="/contests/${c.id}">${c.name}</a><span class="when">${formatTime(c.start_at)}</span></td><td class="meta wide">${fmt(c)}</td><td class="meta wide">${formatTime(c.start_at)}</td><td class="meta wide">${duration(c)}</td><td class="num">${c.n}</td><td class="meta wide">${STATE[c.state]}${c.joined ? ' · đã tham gia' : ''}</td><td class="act">${action(c)}</td></tr>`)}
  </tbody></table></div>
</section>` : '';
  };
  const body = html`<div class="page">
  <div class="page-head"><div><h1>Contest</h1><p>Các kỳ thi của lớp. Mỗi contest có đồng hồ đếm ngược và bảng xếp hạng riêng.</p></div></div>
  ${contests.length ? ['running', 'upcoming', 'ended'].map(section) : emptyState('Chưa có contest nào.', { href: '/problems', label: 'Xem bài tập' })}
</div>`;
  return layout({ title: 'Contest', user, active: 'contests', body });
}

function joinBox({ user, c, state, me, problems, error }) {
  const here = `/contests/${c.id}`;
  if (me) return html`<div class="panel join"><p>${icon('flag')}Bạn đã tham gia contest này.${state === 'upcoming' ? ' Đề bài sẽ hiện khi contest bắt đầu.' : ''}</p>${state === 'running' && problems[0]?.open ? html`<a class="btn btn-pri" href="${here}/problem/A">Vào bài A</a>` : ''}</div>`;
  if (state === 'ended') return '';
  if (!user) return html`<div class="panel join"><p>Đăng nhập để tham gia contest này.</p><a class="btn btn-pri" href="/login?next=${encodeURIComponent(here)}">${icon('login')}Đăng nhập</a></div>`;
  const bad = !!error;
  return html`<form class="panel join" method="post" action="${here}/join" novalidate>
  <p>${state === 'upcoming' ? 'Bạn có thể tham gia ngay, trước giờ bắt đầu.' : 'Contest đang diễn ra. Tham gia để xem đề và nộp bài.'}</p>
  ${c.invite_code ? html`<div class="field"><label for="f-code">Mã mời</label><input class="input" id="f-code" name="code" autocomplete="off" required${bad ? raw(' aria-invalid="true" aria-describedby="err-code"') : ''}></div>` : ''}
  <button class="btn btn-pri">Tham gia</button>
  ${bad ? html`<p class="field-err" id="err-code" role="alert">${icon('alert')}${error}</p>` : ''}
</form>`;
}

// d: from routes/contests.js load(), plus error from a failed join.
export function contestPage(d) {
  const { c, state, problems } = d;
  const locked = state === 'upcoming' ? 'Đề bài hiện khi contest bắt đầu' : 'Chỉ thí sinh đã tham gia mới xem được';
  const body = html`<div class="page">
  <div class="page-head"><div>
    <div class="crumb"><a href="/contests">Contest</a> / <span>${STATE[state]}</span></div>
    <h1>${c.name}</h1>
    <p class="facts"><span>${facts(d)}</span><span>Thời lượng <b>${duration(c)}</b></span></p>
  </div><div class="actions"><a class="btn btn-sec" href="/contests/${c.id}/scoreboard">Bảng xếp hạng</a></div></div>
  ${joinBox(d)}
  <section aria-labelledby="h-problems">
    <div class="section-h"><h2 id="h-problems">Các bài</h2>${problems.some((p) => p.open) ? '' : html`<span>${locked}.</span>`}</div>
    ${problems.length ? html`<div class="table-wrap"><table class="table plist"><thead><tr><th class="letter">Bài</th><th>Tên bài</th></tr></thead><tbody>
    ${problems.map((p) => html`<tr><td class="letter"><span class="pst">${p.letter}</span></td><td>${p.open ? html`<a class="pname" href="/contests/${c.id}/problem/${p.letter}">${p.title}</a>` : html`<span class="meta">${icon('lock')}${locked}</span>`}</td></tr>`)}
    </tbody></table></div>` : emptyState('Contest này chưa có bài nào.')}
  </section>
</div>`;
  return layout({ title: c.name, user: d.user, active: 'contests', body, contestStrip: d.strip, scripts: ['/public/js/contest.js'] });
}

const hm = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
const ck = (cls, say, glyph, sub = '') => html`<td class="cell"><span class="ck ${cls}" title="${say}"><b aria-hidden="true">${glyph}</b>${sub ? html`<span aria-hidden="true">${sub}</span>` : ''}<span class="sr">${say}</span></span></td>`;
function icpcCell(L, x) {
  if (!x) return html`<td class="cell"></td>`;
  const wrong = x.wrong ? `, sai ${x.wrong} lần` : '';
  if (x.kind === 'judging') return ck('pend', `Bài ${L}: đang chấm${x.wrong ? `, đã${wrong}` : ''}`, '?', 'đang chấm');
  if (x.kind === 'tried') return ck('no', `Bài ${L}: chưa đúng${wrong}`, `−${x.wrong || ''}`);
  return ck(x.kind === 'first' ? 'ok first' : 'ok', `Bài ${L}: đúng ở phút ${x.minutes}${x.wrong ? `, sau ${x.wrong} lần sai` : ''}${x.kind === 'first' ? ', giải đầu tiên' : ''}`, `+${x.wrong || ''}`, hm(x.minutes));
}
function ioiCell(L, x) {
  if (!x) return html`<td class="cell"></td>`;
  const cls = x.max > 0 && x.score === x.max ? 'full' : x.score > 0 ? 'part' : 'zero';
  // shortcut: a judging IOI cell keeps its current points (only the title says so), until the board shows pending cells
  return html`<td class="cell"><span class="pt ${cls}" title="Bài ${L}: ${x.score} điểm${x.judging ? ', đang chấm' : ''}"><b>${x.score}</b><i style="--w:${x.max ? Math.round((x.score * 100) / x.max) : 0}%" aria-hidden="true"></i></span></td>`;
}

// The swappable board: #board, refreshed from /contests/:id/scoreboard/body while running.
export function scoreboardBody(d) {
  const { c, state, board, problems, me } = d;
  const icpc = c.format !== 'ioi', any = board.rows.some((r) => r.cells.some(Boolean)), n = board.rows.length;
  const cols = (icpc ? 4 : 3) + problems.length;
  const A = problems[0];
  const nobody = state === 'upcoming' ? `Contest bắt đầu lúc ${formatTime(c.start_at)}. Bảng xếp hạng sẽ cập nhật từ lần nộp đầu tiên.`
    : state === 'running' ? `Contest đang diễn ra. Bảng xếp hạng sẽ cập nhật ngay khi có lần nộp đầu tiên${n ? `, ${n} thí sinh đang cùng hạng 1` : ''}.`
    : 'Contest đã kết thúc mà không có lần nộp nào.';
  const legend = icpc ? html`<p class="legend">
    <span><span class="ck ok mini" aria-hidden="true"><b>+1</b></span>Đúng, sau 1 lần sai · giờ giải tính từ lúc bắt đầu</span>
    <span><span class="ck ok first mini" aria-hidden="true"><b>+</b></span>Giải đầu tiên</span>
    <span><span class="ck no mini" aria-hidden="true"><b>−2</b></span>Chưa đúng, sai 2 lần</span>
    <span><span class="ck pend mini" aria-hidden="true"><b>?</b></span>Đang chấm</span>
    <span class="rule">Phạt = phút giải + 20 phút mỗi lần sai trước đó, chỉ tính bài đã giải.</span>
  </p>` : html`<p class="legend">
    <span>Mỗi bài lấy lần nộp điểm cao nhất. Ô trống: chưa nộp.</span>
    <span class="rule">Dưới chữ cái: số người đủ điểm / số người đã nộp.</span>
  </p>`;
  return html`<div class="board-page" id="board" data-state="${state}">
  <header class="board-head">
    <div>
      <div class="crumb"><a href="/contests">Contest</a> / <a href="/contests/${c.id}">${c.name}</a></div>
      <h1>Bảng xếp hạng</h1>
      <p class="facts"><span>${facts(d)}</span></p>
    </div>
    <div class="board-state">
      ${state === 'running' ? html`<span class="live"><span class="pulse-dot" aria-hidden="true"></span>Cập nhật trực tiếp</span>`
        : state === 'ended' ? html`<span class="final">Kết quả cuối cùng</span>` : html`<span>Chưa bắt đầu</span>`}
      ${me && any ? html`<span class="me-pos">${state === 'ended' ? 'Bạn xếp hạng' : 'Bạn đang hạng'} <b>${me.rank}</b></span>` : ''}
    </div>
  </header>
  ${state === 'upcoming' ? '' : legend}
  <div class="board-wrap">
    <table class="board ${icpc ? 'icpc' : 'ioi'}">
      <caption class="sr">Bảng xếp hạng ${fmt(c)}, ${state === 'ended' ? 'kết quả cuối cùng' : state === 'running' ? 'cập nhật trực tiếp' : 'contest chưa bắt đầu'}. Dưới chữ cái mỗi bài: ${icpc ? 'số người giải đúng' : 'số người đủ điểm'} / số người đã nộp.</caption>
      <thead><tr>
        <th scope="col" class="rk">Hạng</th><th scope="col" class="who">Thí sinh</th><th scope="col" class="tot">${icpc ? 'Giải' : 'Tổng'}</th>${icpc ? html`<th scope="col" class="pen">Phạt</th>` : ''}
        ${problems.map((p) => html`<th scope="col" class="pc">${p.open ? html`<a href="/contests/${c.id}/problem/${p.letter}" class="pst" aria-label="Bài ${p.letter}">${p.letter}</a>` : html`<span class="pst">${p.letter}</span>`}<span>${p.stat.a} / ${p.stat.b}</span></th>`)}
      </tr></thead>
      <tbody>
      ${any ? board.rows.map((r) => {
        const mine = r.user.id === me?.user.id;
        return html`<tr${mine ? raw(' class="me" aria-current="true"') : ''}>
        <td class="rk">${r.rank}</td>
        <th scope="row" class="who"><a href="/users/${r.user.username}"><span class="av" aria-hidden="true">${initials(r.user.name)}</span><span class="nm">${r.user.name}${mine ? html`<em>bạn</em>` : ''}</span></a></th>
        <td class="tot">${r.total}</td>${icpc ? html`<td class="pen">${r.penalty}</td>` : ''}
        ${r.cells.map((x, i) => (icpc ? icpcCell : ioiCell)(problems[i].letter, x))}
      </tr>`;
      }) : html`<tr class="nobody"><td colspan="${cols}">
        <b>Chưa có ai nộp bài</b>
        <span>${nobody}</span>
        ${state === 'running' && A?.open ? html`<a class="btn btn-pri" href="/contests/${c.id}/problem/A">Vào bài A</a>` : ''}
      </td></tr>`}
      </tbody>
    </table>
  </div>
</div>`;
}

export function scoreboardPage(d) {
  return layout({ title: `Bảng xếp hạng · ${d.c.name}`, user: d.user, active: 'contests', body: scoreboardBody(d), contestStrip: d.strip, scripts: ['/public/js/contest.js'] });
}
