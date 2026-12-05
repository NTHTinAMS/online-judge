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

let lines = 0;
function syncGutter() {
  const n = ta.value.split('\n').length;
  if (n !== lines) { lines = n; gutter.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n'); }
  gutter.scrollTop = ta.scrollTop;
}
ta.addEventListener('scroll', () => { gutter.scrollTop = ta.scrollTop; });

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
  if (d != null) { ta.value = d; syncGutter(); }
});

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
