// Problem page: editor (gutter, Tab, drafts, file upload), submit, live result panel.
{
const wb = document.querySelector('.workbench[data-code]');
if (wb) {
const code = wb.dataset.code;
const ta = document.getElementById('src'), gutter = wb.querySelector('.gutter'), lang = document.getElementById('lang');
const fileIn = document.getElementById('file'), fileNote = document.getElementById('ed-file');
const msg = document.getElementById('ed-msg'), btn = document.getElementById('submit'), say = document.getElementById('judge-say');
const HINT = msg.textContent;
const MAX = 64 * 1024;
const key = () => `cham:draft:${code}:${lang.value}`;
const load = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const show = (text, bad = false) => { msg.textContent = text; msg.classList.toggle('bad', bad); };

// Syntax colours: a highlighted <pre> under the textarea (its text goes transparent once the first paint lands),
// re-tokenized at most once per frame. The textarea stays the only source of truth.
// Only the lines in sight are in the DOM (a 64 KB file has ~2000), redrawn as the scroll crosses 20-line steps.
const ed = wb.querySelector('.editor'), hl = wb.querySelector('.ed-hl');
const LINE = parseFloat(getComputedStyle(ta).lineHeight); // px
let toHtml, frame = 0, rows = [], drawn = '';
function view(force) {
  const first = Math.max(0, (Math.floor(ta.scrollTop / LINE / 20) - 1) * 20), n = Math.ceil(ta.clientHeight / LINE) + 60;
  if (force || drawn !== `${first}/${n}`) {
    drawn = `${first}/${n}`;
    hl.style.paddingTop = `${12 + first * LINE}px`;
    hl.innerHTML = rows.slice(first, first + n).join('');
  }
  hl.style.transform = `translate(${-ta.scrollLeft}px, ${-ta.scrollTop}px)`;
}
function paint() {
  if (!toHtml || frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    rows = toHtml(ta.value, lang.value).split(/(?=<span class="l">)/); // one entry per line; text inside is escaped
    view(true);
    ed.classList.add('hl');
  });
}
import('/public/js/highlight.js').then((m) => { toHtml = m.highlightHtml; paint(); }, () => {}); // no module: plain text stays visible

let lines = 0;
function syncGutter() {
  const n = ta.value.split('\n').length;
  if (n !== lines) { lines = n; gutter.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n'); }
  gutter.scrollTop = ta.scrollTop;
  paint();
}
ta.addEventListener('scroll', () => { gutter.scrollTop = ta.scrollTop; if (toHtml) view(); });

let saveTimer;
function saveSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { save(key(), ta.value); fileNote.textContent = 'đã lưu nháp'; }, 400);
}
ta.addEventListener('input', () => { syncGutter(); saveSoon(); });

const draft = load(key());
if (draft != null) { ta.value = draft; fileNote.textContent = 'đã lưu nháp'; }
syncGutter();

// A language with no draft keeps the current text (C++17 -> C++20 is usually the same code).
let lastKey = key();
lang.addEventListener('change', () => {
  clearTimeout(saveTimer);
  save(lastKey, ta.value);
  const d = load(lastKey = key());
  if (d != null) ta.value = d;
  syncGutter(); // also recolours for the new language
});

// Resizing: the statement/workbench divider (desktop only, hidden on phones by CSS) and the editor height grip.
// Both are pointer- and keyboard-operable and persist in localStorage.
const prob = wb.parentElement, split = wb.querySelector('.split'), grip = wb.querySelector('.ed-grip');
// Nothing stored keeps the CSS defaults (640px workbench, editor filling the workbench); the setters only label then.
const share = () => 100 - (wb.offsetWidth / prob.offsetWidth) * 100; // statement width in %
function setSplit(v) {
  if (v) prob.style.setProperty('--wb', `${100 - Math.min(70, Math.max(30, v))}%`);
  split.setAttribute('aria-valuenow', Math.round(share()));
}
function setHeight(h) {
  if (h) ed.style.flex = `0 1 ${Math.max(120, h)}px`; // may still shrink when the workbench is full
  if (toHtml) view(); // a taller editor shows more lines
  const n = Math.round((ed.offsetHeight - 24) / LINE);
  grip.setAttribute('aria-valuenow', n);
  grip.setAttribute('aria-valuetext', `${n} dòng`);
}
const keepSplit = () => save('cham:split', share().toFixed(1));
const keepHeight = () => save('cham:editor-h', ed.offsetHeight);
function drag(el, start, end) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    el.classList.add('drag');
    const move = start(e);
    el.addEventListener('pointermove', move);
    el.addEventListener('lostpointercapture', () => { el.removeEventListener('pointermove', move); el.classList.remove('drag'); end(); }, { once: true });
  });
}
drag(split, () => (e) => { const r = prob.getBoundingClientRect(); setSplit(((e.clientX - r.left) / r.width) * 100); }, keepSplit);
drag(grip, (e0) => { const h0 = ed.offsetHeight; return (e) => setHeight(h0 + e.clientY - e0.clientY); }, keepHeight);
split.addEventListener('keydown', (e) => {
  const d = { ArrowLeft: -5, ArrowRight: 5 }[e.key];
  if (d) { e.preventDefault(); setSplit(Math.round(share()) + d); keepSplit(); }
});
grip.addEventListener('keydown', (e) => {
  const d = { ArrowUp: -2, ArrowDown: 2 }[e.key];
  if (d) { e.preventDefault(); setHeight(ed.offsetHeight + d * LINE); keepHeight(); }
});
setSplit(+load('cham:split'));
setHeight(+load('cham:editor-h'));

// Tab inserts 4 spaces; Esc frees the next Tab to leave the editor (no keyboard trap).
let tabFree = false;
ta.addEventListener('focus', () => { tabFree = false; });
ta.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { tabFree = true; return; }
  if (e.key === 'Tab' && !tabFree && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
    e.preventDefault();
    // execCommand keeps the undo stack; setRangeText is the fallback
    if (!document.execCommand('insertText', false, '    ')) { ta.setRangeText('    ', ta.selectionStart, ta.selectionEnd, 'end'); syncGutter(); saveSoon(); }
  }
  if (e.key !== 'Escape') tabFree = false;
});

fileIn.addEventListener('change', async () => {
  const f = fileIn.files[0];
  fileIn.value = '';
  if (!f) return;
  if (f.size > MAX) return show('File quá lớn, mã nguồn tối đa 64 KB.', true);
  ta.value = await f.text();
  if (/\.py$/i.test(f.name)) lang.value = 'py3';
  else if (lang.value === 'py3') lang.value = 'cpp17';
  clearTimeout(saveTimer);
  save(lastKey = key(), ta.value);
  syncGutter();
  fileNote.textContent = `${f.name} · đã lưu nháp`;
  show(HINT);
});

let busy = false;
async function submit() {
  if (busy) return;
  if (!ta.value.trim()) return show('Mã nguồn đang trống.', true);
  busy = btn.disabled = true;
  try {
    const r = await fetch(`/problems/${encodeURIComponent(code)}/submit`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lang: lang.value, source: ta.value }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok) { show(HINT); watch(j.id); }
    else show(j.error ?? (r.status === 413 ? 'Mã nguồn quá dài (tối đa 64 KB).' : 'Không nộp được bài, hãy thử lại.'), true);
  } catch { show('Mất kết nối, hãy thử lại.', true); }
  busy = btn.disabled = false;
}
btn.addEventListener('click', submit);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submit(); }
});

// "Chạy thử": samples (read from the statement) or the student's own input, run at once; nothing is submitted.
const runOut = document.getElementById('run-out'), runIn = document.getElementById('run-in');
const runBtns = [...wb.querySelectorAll('.run-btns button')];
const VERD = { AC: 'Đúng', WA: 'Sai', TLE: 'Quá thời gian', MLE: 'Quá bộ nhớ', RE: 'Lỗi khi chạy', IE: 'Lỗi máy chấm' };
const el = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
async function run(tests, names) {
  if (runBtns[0].disabled) return;
  if (!ta.value.trim()) return show('Mã nguồn đang trống.', true);
  runBtns.forEach((b) => { b.disabled = true; });
  runOut.replaceChildren(el('p', 'Đang chạy…'));
  try {
    const r = await fetch(`/problems/${encodeURIComponent(code)}/run`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lang: lang.value, source: ta.value, tests }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) runOut.replaceChildren(el('p', j.error ?? 'Không chạy được, hãy thử lại.', 'bad'));
    else if (j.compile_log != null) runOut.replaceChildren(el('h4', 'Lỗi biên dịch', 'bad'), el('pre', j.compile_log));
    else runOut.replaceChildren(...j.results.flatMap((x, i) => {
      const custom = tests[i].out == null, ran = custom && (x.v === 'AC' || x.v === 'WA');
      const out = x.out ?? (x.v === 'AC' ? (tests[i].out ?? '') : '');
      return [el('h4', `${names[i]}: ${ran ? 'Đã chạy' : VERD[x.v] ?? x.v} · ${x.time_ms} ms`, ran || x.v === 'AC' ? '' : 'bad'),
        el('pre', out || '(không in gì)'), ...(!custom && x.v !== 'AC' ? [el('h4', 'Output mong đợi'), el('pre', tests[i].out)] : [])];
    }));
  } catch { runOut.replaceChildren(el('p', 'Mất kết nối, hãy thử lại.', 'bad')); }
  runBtns.forEach((b) => { b.disabled = false; });
}
document.getElementById('run-samples')?.addEventListener('click', () => {
  const s = [...document.querySelectorAll('.sample')].map((d) => d.querySelectorAll('pre'));
  run(s.map(([i, o]) => ({ in: i.textContent, out: o.textContent })), s.map((_, i) => `Ví dụ ${i + 1}`));
});
document.getElementById('run-custom')?.addEventListener('click', () => run([{ in: runIn.value }], ['Input của bạn']));

// Live panel: poll every 700 ms until done; swap only when the HTML changed so finished
// segments do not replay their draw-in. Status changes are announced through #judge-say.
const words = (el) => el.innerText.replace(/\s+/g, ' ').trim();
let timer, watching, lastHtml, lastStatus = document.getElementById('journey')?.dataset.status;
function watch(id) {
  clearTimeout(timer);
  watching = id;
  lastStatus = null;
  poll(id, 0);
}
async function poll(id, fails) {
  let wait = 700;
  try {
    const r = await fetch(`/submissions/${id}/panel`, { cache: 'no-store' });
    if (id !== watching || r.status === 404) return;
    if (!r.ok) throw new Error(`HTTP ${r.status}`); // 5xx: back off and retry
    const text = await r.text(), status = r.headers.get('x-status');
    if (text !== lastHtml) { lastHtml = text; document.getElementById('journey').outerHTML = text; }
    if (status !== lastStatus) {
      lastStatus = status;
      const p = document.getElementById('journey');
      say.textContent = `${words(p.querySelector('.j-status'))}, ${words(p.querySelector('.j-score'))} điểm`;
    }
    if (status === 'done') return;
    fails = 0;
  } catch { wait = Math.min(10000, 700 * 2 ** ++fails); }
  if (id === watching) timer = setTimeout(() => poll(id, fails), wait);
}
const panel = document.getElementById('journey');
if (panel && ['queued', 'judging'].includes(panel.dataset.status)) { watching = panel.dataset.sub; lastHtml = panel.outerHTML; poll(watching, 0); }
}
}
