import { html } from '../html.js';
import { icon, verdictLabel, verdictChip } from './components.js';
import { scoreSubmission, groupScore } from '../scoring.js';

const SPUR = html`<svg class="spur" viewBox="0 0 34 48" preserveAspectRatio="none" aria-hidden="true"><path class="trunk" d="M10 0V48" vector-effect="non-scaling-stroke"/><path class="bend" d="M10 0V10L24 24H34" vector-effect="non-scaling-stroke"/></svg>`;
const FAIL = { TLE: 'bad-tle', MLE: 'bad-tle' }; // anything else failing is scarlet
const CLS = { AC: 'ac', TLE: 'tle', MLE: 'mle', WA: 'wa', RE: 're' };
const BRANCH_SR = { '': 'chưa chấm', ok: 'đạt', live: 'đang chấm', fail: 'không đạt' };
const results = (sub) => (sub ? JSON.parse(sub.results || '[]') : []);
// CE/IE (and queued) leave the line at rest
const atRest = (sub) => !sub || sub.status === 'queued' || (sub.status === 'done' && ['CE', 'IE'].includes(sub.verdict));

// groups: problems.groups; sub: submissions row or null. Stations are numbered within their group (t).
export function renderNetwork(groups, sub, { variant = 'panel' } = {}) {
  const map = variant === 'map';
  const rs = atRest(sub) ? [] : results(sub);
  const last = rs.findLast((x) => x.v !== 'SK');
  let runPlaced = sub?.status !== 'judging';
  const branches = groups.map((grp, g) => {
    let failed = null, acs = 0, run = false, skipFrom = 0;
    const batch = grp.batch !== false; // a per-test group keeps running after a failure
    const stops = Array.from({ length: grp.tests }, (_, i) => {
      const n = i + 1; // shortcut: per-group station numbers (brief's test); global numbering would be offset + n
      const x = rs.find((y) => y.g === g && y.t === n);
      let cls = 'wait', sr = '', tag = '';
      const here = !x && !(batch && failed) && !runPlaced;
      if (x && x.v !== 'SK' && !(batch && failed)) {
        cls = CLS[x.v] ?? 're';
        sr = `Test ${n}: ${verdictLabel(x.v).toLowerCase()}`;
        if (x.v === 'AC') acs++;
        else { failed ||= x.v; tag = `${n} · ${x.v}`; }
        if (x === last) cls += ' landed';
      } else if ((batch && failed) || x) { // x here is an SK line
        cls = 'skip'; sr = `Test ${n}: bỏ qua`;
        skipFrom ||= n;
        if (map && n === grp.tests) tag = `bỏ qua ${skipFrom === n ? n : `${skipFrom}–${n}`}`; // the map labels the skipped run once, at its end
      } else if (here) {
        runPlaced = run = true;
        cls = 'run'; sr = `Test ${n}: đang chạy`; tag = map ? String(n) : `Test ${n}`;
      }
      if (map && !tag && cls !== 'skip') { tag = String(n); if (n !== 1 && n % 5) cls += ' minor'; } // a dense map labels only 1, 5, 10…
      return html`<li class="stop ${cls}">${here ? html`<i aria-hidden="true"></i>` : ''}${tag ? html`<span class="tag">${tag}</span>` : ''}${sr ? html`<span class="sr">${sr}</span>` : ''}</li>`;
    });
    const state = failed && (batch || !run) ? 'fail' : grp.tests && acs === grp.tests ? 'ok' : run || ((acs || failed) && sub.status === 'judging') ? 'live' : '';
    const pts = state === 'live' ? 'đang chấm' : grp.sample || !state ? `${grp.points} điểm` : `${groupScore(grp, acs)} / ${grp.points}`;
    const cls = [state, failed && (FAIL[failed] ?? 'bad-wa'), map && 'has-tags', map && grp.tests > 25 && 'dense'].filter(Boolean).join(' ');
    return html`<div class="branch${cls ? ' ' + cls : ''}" style="--n:${grp.tests}">${SPUR}<ol class="stops" aria-label="${grp.label}, ${grp.tests} test, ${BRANCH_SR[state]}">${stops}</ol><div class="bh"><b>${grp.label}</b><span>${pts}</span></div></div>`;
  });
  return html`<div class="network">${branches}</div>`;
}

export const ms = (n) => `${(n / 1000).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} s`;
export const mb = (kb) => `${(kb / 1024).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} MB`;

// The whole result panel on the problem page. sub: the viewer's latest submission row or null.
export function resultPanel(problem, sub, user) {
  const groups = JSON.parse(problem.groups);
  const total = groups.reduce((s, g) => s + g.tests, 0);
  const max = groups.reduce((s, g) => s + g.points, 0);
  const rs = results(sub);
  let status, meta, score = null, foot;
  if (!sub) {
    status = 'Chưa có lần nộp nào';
    meta = `${total} test · ${groups.length} nhóm`;
    foot = user ? 'Bấm Nộp bài, từng test sẽ chạy dần trên các tuyến này.' : 'Đăng nhập để nộp bài và xem kết quả chấm ở đây.';
  } else if (sub.status !== 'done') {
    const judging = sub.status === 'judging';
    status = html`${judging ? html`<span class="pulse-dot" aria-hidden="true"></span>` : ''}${verdictLabel(sub.status)}`;
    meta = `test ${judging ? Math.min(total, rs.length + 1) : 0} / ${total} · lần nộp #${sub.id}`;
    score = judging ? scoreSubmission(groups, rs).score : null;
    foot = judging ? 'Kết quả cập nhật trực tiếp, bạn cứ tiếp tục sửa code.' : 'Bài của bạn đang chờ đến lượt chấm.';
  } else {
    status = verdictChip(sub);
    score = sub.score ?? 0;
    const ran = rs.filter((x) => x.v !== 'SK').length;
    meta = atRest(sub) ? `lần nộp #${sub.id}` : `test ${ran} / ${total} · lần nộp #${sub.id}`;
    foot = sub.verdict === 'CE' ? 'Trình biên dịch báo lỗi, xem chi tiết để biết dòng nào.'
      : sub.verdict === 'IE' ? 'Hệ thống chấm gặp sự cố. Hãy nộp lại sau ít phút.'
      : `Chạy lâu nhất ${ms(sub.time_ms ?? 0)} · bộ nhớ ${mb(sub.memory_kb ?? 0)}`;
  }
  return html`<section class="journey" id="journey" aria-label="Kết quả chấm" data-sub="${sub?.id ?? ''}" data-status="${sub?.status ?? ''}">
  <div class="j-head"><span class="j-status">${status}</span><span class="j-meta">${meta}</span><span class="j-score">${score ?? '—'}<small> / ${max}</small></span></div>
  ${renderNetwork(groups, sub, { variant: 'panel' })}
  <div class="j-foot"><span>${foot}</span>${sub ? html`<a class="link" href="/submissions/${sub.id}">Xem chi tiết${icon('arrow')}</a>` : ''}</div>
</section>`;
}
