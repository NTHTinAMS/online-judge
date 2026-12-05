import { html, raw } from '../html.js';
import { layout } from './layout.js';
import { initials, emptyState } from './components.js';

// rows: globalRanking(db). The viewer's row gets the scoreboard's own-row tint and the "bạn" tag.
export function rankingPage({ user, rows }) {
  const body = html`<div class="page">
  <div class="page-head"><div><h1>Bảng xếp hạng</h1><p>Xếp theo số bài đã giải trọn điểm.</p></div></div>
  ${rows.length ? html`<div class="board-wrap slim"><table class="board"><thead><tr><th class="rk" scope="col">Hạng</th><th class="who" scope="col">Thành viên</th><th class="tot" scope="col">Đã giải</th></tr></thead><tbody>
  ${rows.map((r) => {
    const me = user?.id === r.user.id;
    return html`<tr${me ? raw(' class="me" aria-current="true"') : ''}><td class="rk">${r.rank}</td><th scope="row" class="who"><a href="/users/${r.user.username}"><span class="av" aria-hidden="true">${initials(r.user.name)}</span><span class="nm">${r.user.name}${me ? html`<em>bạn</em>` : ''}</span></a></th><td class="tot">${r.solved}</td></tr>`;
  })}
  </tbody></table></div>`
  : emptyState('Chưa có ai giải trọn điểm bài nào.', { href: '/problems', label: 'Xem bài tập' })}
</div>`;
  return layout({ title: 'Bảng xếp hạng', user, active: 'ranking', body });
}

// person: {username, name}; solved: problems the viewer may see; total: all solved; rank: from globalRanking or undefined.
export function profilePage({ user, person, solved, total, rank, subs }) {
  const own = user?.id === person.id;
  const body = html`<div class="page">
  <div class="page-head"><div><h1>${person.name}</h1><p>@${person.username}</p></div>
    ${own ? html`<div class="actions"><a class="btn btn-sec" href="/submissions?mine=1">Bài nộp của tôi</a></div>` : ''}</div>
  <div class="facts"><span>Đã giải <b>${total}</b> bài</span><span>Đã nộp <b>${subs}</b> lần</span>${rank ? html`<span>Hạng <b>${rank}</b></span>` : ''}</div>
  <div class="section-h"><h2>Bài đã giải</h2>${total > solved.length ? html`<span>Còn ${total - solved.length} bài bạn chưa xem được.</span>` : ''}</div>
  ${solved.length ? html`<div class="table-wrap"><table class="table plist"><thead><tr><th>Mã</th><th>Tên bài</th></tr></thead><tbody>
  ${solved.map((p) => html`<tr><td class="pcode meta"><a href="/problems/${p.code}">${p.code}</a></td><td><a class="pname" href="/problems/${p.code}">${p.title}</a></td></tr>`)}
  </tbody></table></div>`
  : emptyState(own ? 'Bạn chưa giải trọn điểm bài nào.' : 'Chưa giải trọn điểm bài nào.', own ? { href: '/problems', label: 'Xem bài tập' } : null)}
</div>`;
  return layout({ title: person.name, user, body });
}
