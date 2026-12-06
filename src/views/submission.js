import { html, raw, esc } from '../html.js';
import { layout } from './layout.js';
import { icon, verdictLabel, verdictChip, langLabel, formatTime, timeAgo, pager, emptyState } from './components.js';
import { renderNetwork, ms, mb } from './network.js';
import { highlight } from '../highlight.js';
import { firstDiffLine } from '../diff.js';
import { scoreSubmission, maxPoints, groupScore } from '../scoring.js';

const ROW = { TLE: 'tle', MLE: 'tle', WA: 'wa', RE: 'wa', IE: 'wa' };
const span = (a, b) => (a === b ? String(a) : `${a}–${b}`);
const done = (sub) => sub.status === 'done';
const ran = (sub) => done(sub) && sub.time_ms != null && !['CE', 'IE'].includes(sub.verdict);
const runTime = (sub, limit) => (sub.time_ms > limit ? `> ${ms(limit)}` : ms(sub.time_ms)); // a killed run's time means nothing past the limit

// Browsers drop one newline right after <pre>; the leading \n keeps the text's own first blank line.
// line n (1-based) is wrapped in <ins>/<del>: the first line where expected and actual differ.
function ioPre(text, n = -1, tag = 'ins') {
  const lines = text.split(/\r?\n/);
  return html`<pre>\n${lines.map((l, i) => html`${i ? '\n' : ''}${i !== n - 1 ? l : tag === 'ins' ? html`<ins>${l}</ins>` : html`<del>${l}</del>`}`)}</pre>`;
}

function diffBlock(x, file) {
  const out = x.out ?? '';
  const n = firstDiffLine(file.out, out);
  return html`<div class="diff"><span class="rail"></span><div class="diff-body">
  <div class="diff-tabs">${n > 0 ? html`<span>Khác nhau từ dòng ${n}</span>` : ''}${x.note ? html`<span>${x.note}</span>` : ''}<em>Dữ liệu test ví dụ là công khai</em></div>
  <div class="diff-grid"><div><h3>Input</h3>${ioPre(file.in)}</div><div><h3>Output mong đợi</h3>${ioPre(file.out, n, 'ins')}</div><div><h3>Output của bạn</h3>${out ? ioPre(out, n, 'del') : html`<p class="diff-none">Chương trình không in ra gì.</p>`}</div></div>
</div></div>`;
}

// The per-test strip. Stations are numbered within their group, and the running test is
// placed exactly as renderNetwork places it, so the map and the strip always agree.
function strip(groups, sub, problem, files) {
  const rs = JSON.parse(sub.results || '[]');
  let runPlaced = sub.status !== 'judging';
  return groups.map((grp, g) => {
    const rows = [];
    let failedAt = 0, acs = 0, run = false, pending = null; // pending: a run of skipped or waiting tests
    const batch = grp.batch !== false; // a per-test group keeps running after a failure
    const flush = () => {
      if (!pending) return;
      const { kind, from, to } = pending;
      rows.push(kind === 'skip'
        ? html`<div class="skipnote"><span class="rail"></span><span>Test ${span(from, to)} được bỏ qua${failedAt ? ` vì subtask đã dừng ở test ${failedAt}` : ''}.</span></div>`
        : html`<div class="row wait"><span class="rail"></span><span class="n">${span(from, to)}</span><span class="v">${done(sub) ? 'Không chạy' : 'Đang chờ'}</span><span class="t"></span><span class="mem"></span></div>`);
      pending = null;
    };
    for (let n = 1; n <= grp.tests; n++) {
      const x = rs.find((y) => y.g === g && y.t === n);
      if (x && x.v !== 'SK' && !(batch && failedAt)) {
        flush();
        const cls = ROW[x.v], pct = Math.min(100, Math.max(1, Math.round((x.time_ms / problem.time_ms) * 100)));
        rows.push(html`<div class="row${cls ? ' ' + cls : ''}"><span class="rail"></span><span class="n">${n}</span><span class="v"><span class="sign">${x.v}</span>${verdictLabel(x.v)}</span><span class="t"><span class="bar"><i style="width:${pct}%"></i></span>${x.v === 'TLE' ? `> ${ms(problem.time_ms)}` : ms(x.time_ms)}</span><span class="mem">${mb(x.mem_kb)}</span></div>`);
        if (x.v === 'AC') acs++;
        else {
          failedAt ||= n;
          // files holds only sample-group tests, and only for the author
          if (grp.sample && files[`${g}:${n}`]) rows.push(diffBlock(x, files[`${g}:${n}`]));
        }
        continue;
      }
      if (!x && !(batch && failedAt) && !runPlaced) {
        flush();
        runPlaced = run = true;
        rows.push(html`<div class="row run"><span class="rail"></span><span class="n">${n}</span><span class="v">Đang chạy…</span><span class="t"></span><span class="mem"></span></div>`);
        continue;
      }
      const kind = (batch && failedAt) || x ? 'skip' : 'wait';
      if (pending?.kind !== kind) { flush(); pending = { kind, from: n }; }
      pending.to = n;
    }
    flush();
    const ok = grp.tests > 0 && acs === grp.tests;
    const pts = grp.sample ? `${grp.points} điểm` : ok ? `${grp.points} / ${grp.points}` : failedAt && (batch || !run) ? `${groupScore(grp, acs)} / ${grp.points}`
      : run || ((acs || failedAt) && sub.status === 'judging') ? 'đang chấm' : `${grp.points} điểm`;
    return html`<div class="sgroup${ok ? ' ok' : ''}"><div class="sg-h"><span class="ring"></span><b>${grp.label}<span>test 1–${grp.tests}${ok ? ' · tất cả chấp nhận' : ''}</span></b><em>${pts}</em></div>${rows}</div>`;
  });
}

// " ở Subtask 2, test 3": where the submission stopped (tests are numbered within their group).
function stoppedAt(groups, sub) {
  if (sub.status === 'judging') {
    const total = groups.reduce((s, g) => s + g.tests, 0);
    return ` test ${Math.min(total, JSON.parse(sub.results || '[]').length + 1)} / ${total}`;
  }
  const x = done(sub) && !['AC', 'CE', 'IE'].includes(sub.verdict) && JSON.parse(sub.results || '[]').find((y) => y.v !== 'AC' && y.v !== 'SK');
  const grp = x && groups[x.g];
  return grp ? ` ở ${grp.sample ? `test ví dụ ${x.t}` : grp.batch === false ? `test ${x.t}` : `${grp.label}, test ${x.t}`}` : '';
}

// A compile error names a line of main.cpp / main.py: band that line in the source.
const errLine = (sub) => (sub.verdict === 'CE' ? Number(/main\.(?:cpp|py)(?::(\d+):\d+: (?:fatal )?error|", line (\d+))/.exec(sub.compile_log ?? '')?.slice(1).find(Boolean) ?? 0) : 0);
function sourceCode(sub) {
  // no empty numbered line after the file's final newline
  const bad = errLine(sub), lines = String(highlight(sub.source.replace(/\r?\n$/, ''), sub.lang)).split('<span class="l">');
  return raw(lines.map((s, i) => (i === 0 ? s : (i === bad ? '<span class="l err">' : '<span class="l">') + s)).join(''));
}

const LINE_SVG = html`<svg class="line" width="64" height="24" viewBox="0 0 64 24" fill="none" aria-hidden="true"><path d="M4 12H60" stroke="var(--ink-4)" stroke-width="2.5" stroke-dasharray="4 4"/><circle cx="6" cy="12" r="5" fill="var(--scarlet)" stroke="var(--station)" stroke-width="2.5"/></svg>`;

// The swappable main content: #sub, polled from /submissions/:id/body while not done.
// [data-live] parts are swapped during judging; the source card is left alone until the end.
export function submissionBody({ user, sub, problem, author, contest, showCode, files }) {
  const groups = JSON.parse(problem.groups);
  const max = maxPoints(problem.groups);
  const ce = done(sub) && sub.verdict === 'CE';
  const score = done(sub) ? sub.score ?? 0 : sub.status === 'judging' ? scoreSubmission(groups, JSON.parse(sub.results || '[]')).score : '—';
  const file = `${problem.code.toLowerCase()}.${sub.lang === 'py3' ? 'py' : 'cpp'}`;
  const mapNote = sub.status === 'queued' ? 'Bài đang chờ đến lượt chấm.' : sub.status === 'judging' ? 'Mỗi ga là một test. Điểm đang tạm tính.'
    : groups.some((g) => !g.sample && g.batch !== false) ? 'Mỗi ga là một test. Một test sai thì các test sau trong subtask đó được bỏ qua.'
    : 'Mỗi ga là một test. Mọi test đều được chấm, điểm tính theo số test đúng.';
  return html`<div class="sub-page" id="sub" data-id="${sub.id}" data-status="${sub.status}">
  <header class="sub-head" id="sub-head" data-live>
    <div>
      <div class="crumb"><a href="/submissions">Bài nộp</a> / <span>#${sub.id}</span></div>
      <h1><a href="/problems/${problem.code}">${problem.title}</a></h1>
      <div class="verdict-line">${verdictChip(sub, stoppedAt(groups, sub))}</div>
      <div class="facts">
        <span><a href="/users/${author.username}"><b>${author.name}</b></a></span>
        <span>${langLabel(sub.lang)}</span>
        ${contest ? html`<span>Contest <a href="/contests/${contest.id}"><b>${contest.name}</b></a></span>` : ''}
        <span>Nộp lúc <b>${formatTime(sub.created_at)}</b></span>
        ${ran(sub) ? html`<span>Thời gian lớn nhất <b>${runTime(sub, problem.time_ms)}</b></span><span>Bộ nhớ lớn nhất <b>${mb(sub.memory_kb)}</b></span>` : ''}
      </div>
    </div>
    <div class="sub-score">
      <div class="big">${score}<small> / ${max}</small></div>
      ${user?.id === sub.user_id ? html`<div class="sub-actions"><a class="btn btn-sec" href="/problems/${problem.code}">${icon('redo')}Sửa và nộp lại</a></div>` : ''}
    </div>
  </header>

  ${ce ? '' : html`<section class="mapsec" id="sub-map" data-live aria-label="Hành trình chấm">
    <div class="section-h"><h2>Hành trình chấm</h2><span>${mapNote}</span></div>
    <div class="map">${renderNetwork(groups, sub, { variant: 'map' })}</div>
  </section>`}

  <div class="cols">
    ${ce ? html`<section>
      <div class="section-h"><h2>Thông báo biên dịch</h2><span>${sub.lang === 'py3' ? 'python3 -m py_compile' : `g++ -std=${sub.lang === 'cpp20' ? 'c++20' : 'c++17'} -O2`}</span></div>
      <div class="compiler">
        <div class="cenote">${LINE_SVG}<span>Chương trình không biên dịch được nên chưa test nào được chạy. Lần nộp này không bị tính phạt.</span></div>
        ${showCode ? html`<pre>\n${raw(esc(sub.compile_log ?? '').replace(/\b(?:fatal )?error:|\b\w+Error:/g, '<span class="e">$&</span>'))}</pre>`
          : html`<p class="source-note">${icon('lock')}Nhật ký biên dịch chỉ hiển thị với người nộp và giáo viên.</p>`/* g++ quotes the offending source lines */}
      </div>
    </section>` : html`<section id="sub-tests" data-live>
      <div class="section-h"><h2>Từng test</h2><span>Giới hạn ${(problem.time_ms / 1000).toLocaleString('vi-VN')} giây, ${problem.memory_mb} MB</span></div>
      ${done(sub) && sub.verdict === 'IE' ? html`<div class="flash bad">${icon('alert')}Hệ thống chấm gặp sự cố giữa chừng. Hãy nộp lại sau ít phút.</div>` : ''}
      <div class="strip">${strip(groups, sub, problem, showCode ? files : {})}</div>
    </section>`}

    <section>
      <div class="section-h"><h2>Mã nguồn</h2>${showCode ? html`<span>${icon('lock')} Chỉ người nộp và giáo viên xem được mã này</span>` : ''}</div>
      ${showCode ? html`<div class="source">
        <div class="source-h"><b>${file}</b> ${langLabel(sub.lang)}<button class="btn btn-ghost copy" type="button">${icon('copy')}Sao chép</button></div>
        <pre class="code"><code>${sourceCode(sub)}</code></pre>
      </div>` : html`<div class="source"><p class="source-note">${icon('lock')}Mã nguồn chỉ hiển thị với người nộp và giáo viên.</p></div>`}
    </section>
  </div>
</div>`;
}

export function submissionPage(d) {
  return layout({ title: `Bài nộp #${d.sub.id}`, user: d.user, active: 'submissions', scripts: ['/public/js/submission.js'],
    body: html`${submissionBody(d)}<p class="sr" role="status" id="sub-say"></p>` });
}

// rows: submissions joined with username, name, code, title, groups; already filtered by canSeeSubmission.
export function submissionList({ user, rows, page, pages, mine, problem, now }) {
  const href = (o) => { const q = new URLSearchParams(Object.entries(o).filter(([, v]) => v)); return q.size ? `/submissions?${q}` : '/submissions'; };
  const here = { mine: mine ? '1' : '', problem };
  const cur = (on) => (on ? raw(' aria-current="page"') : '');
  const body = html`<div class="page">
  <div class="page-head"><div><h1>Bài nộp</h1><p>${problem ? html`Bài ${problem} · <a class="link" href="${href({ ...here, problem: '' })}">Bỏ lọc</a>` : mine ? 'Các lần nộp của bạn, mới nhất trước.' : 'Mọi lần nộp bạn được xem, mới nhất trước.'}</p></div>
    ${user ? html`<nav class="tabs" aria-label="Lọc bài nộp"><a href="${href({ ...here, mine: '1' })}"${cur(mine)}>Của tôi</a><a href="${href({ ...here, mine: '' })}"${cur(!mine)}>Tất cả</a></nav>` : ''}</div>
  ${rows.length ? html`<div class="table-wrap"><table class="table slist"><thead><tr><th>#</th><th class="wide">Lúc nộp</th><th class="wide">Người nộp</th><th>Bài</th><th class="wide">Ngôn ngữ</th><th>Kết quả</th><th class="num wide">Điểm</th><th class="num wide">Thời gian</th><th class="num wide">Bộ nhớ</th></tr></thead><tbody>
  ${rows.map((s) => html`<tr><td><a href="/submissions/${s.id}">#${s.id}</a></td><td class="meta wide"><time datetime="${new Date(s.created_at).toISOString()}" title="${formatTime(s.created_at)}">${timeAgo(s.created_at, now)}</time></td><td class="by wide"><a href="/users/${s.username}">${s.name}</a></td><td class="prob"><a class="pname" href="/problems/${s.code}">${s.title}</a><span class="ph">${s.name} · ${timeAgo(s.created_at, now)}</span></td><td class="meta wide">${langLabel(s.lang)}</td><td class="res">${verdictChip(s)}${done(s) ? html`<span class="ph"><b>${s.score ?? 0}</b> / ${maxPoints(s.groups)} điểm</span>` : ''}</td><td class="num wide">${done(s) ? html`${s.score ?? 0}<span class="meta"> / ${maxPoints(s.groups)}</span>` : '—'}</td><td class="num meta wide">${ran(s) ? runTime(s, s.limit_ms) : '—'}</td><td class="num meta wide">${ran(s) ? mb(s.memory_kb) : '—'}</td></tr>`)}
  </tbody></table></div>
  ${pager({ page, pages, href: (n) => href({ ...here, page: n > 1 ? String(n) : '' }) })}`
  : mine ? emptyState('Bạn chưa nộp bài nào.', { href: '/problems', label: 'Xem bài tập' })
    : emptyState(problem ? `Chưa có lần nộp nào cho bài ${problem}.` : 'Chưa có lần nộp nào.')}
</div>`;
  return layout({ title: 'Bài nộp', user, active: 'submissions', body });
}
