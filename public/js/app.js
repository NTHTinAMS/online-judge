// Theme toggle (system -> light -> dark), phone menu, "/" focuses search.
{ // block scope: classic scripts share one global lexical scope with page scripts
const root = document.documentElement;
const themeBtn = document.querySelector('.theme-btn');
const NAMES = { system: 'theo hệ thống', light: 'sáng', dark: 'tối' };
const mode = () => root.dataset.theme ?? 'system';
function syncTheme() {
  if (!themeBtn) return;
  themeBtn.title = `Giao diện: ${NAMES[mode()]}`;
  themeBtn.setAttribute('aria-label', `Giao diện: ${NAMES[mode()]}. Bấm để đổi`);
}
themeBtn?.addEventListener('click', () => {
  const next = { system: 'light', light: 'dark', dark: 'system' }[mode()];
  if (next === 'system') delete root.dataset.theme; else root.dataset.theme = next;
  try { next === 'system' ? localStorage.removeItem('cham:theme') : localStorage.setItem('cham:theme', next); } catch {}
  syncTheme();
});
syncTheme();

const bar = document.querySelector('.top');
const menuBtn = bar?.querySelector('.menu-btn');
function setMenu(open) {
  bar.classList.toggle('open', open);
  menuBtn.setAttribute('aria-expanded', String(open));
  menuBtn.setAttribute('aria-label', open ? 'Đóng menu' : 'Mở menu');
}
menuBtn?.addEventListener('click', () => setMenu(!bar.classList.contains('open')));

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && bar?.classList.contains('open')) { setMenu(false); menuBtn.focus(); return; }
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
  if (e.target.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
  const q = document.querySelector('.search input');
  if (!q) return;
  e.preventDefault();
  if (!q.getClientRects().length && menuBtn) setMenu(true); // phone: search lives in the menu
  q.focus();
});
}
