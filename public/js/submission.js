// Submission page: live updates while queued/judging, and the source copy button.
{
const say = document.getElementById('sub-say');
const words = (el) => (el ? el.innerText.replace(/\s+/g, ' ').trim() : '');
let page = document.getElementById('sub');

// Poll every 700 ms. During judging only the [data-live] parts are swapped (and only when
// they changed), so the source card keeps its scroll and selection; at "done" the whole
// content is swapped once. 404 stops; 5xx and network errors back off and retry.
if (page && ['queued', 'judging'].includes(page.dataset.status)) {
  const id = page.dataset.id;
  let last = page.dataset.status;
  const poll = async (fails) => {
    let wait = 700;
    try {
      const r = await fetch(`/submissions/${id}/body`, { cache: 'no-store' });
      if (r.status === 404) return;
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const status = r.headers.get('x-status'), tpl = document.createElement('template');
      tpl.innerHTML = await r.text();
      const next = tpl.content.firstElementChild;
      if (status === 'done') { page.replaceWith(next); page = next; }
      else for (const el of next.querySelectorAll('[data-live]')) {
        const cur = document.getElementById(el.id);
        if (cur && cur.outerHTML !== el.outerHTML) cur.replaceWith(el);
      }
      if (status !== last) {
        last = status;
        say.textContent = `${words(document.querySelector('.verdict-line'))}, ${words(document.querySelector('.sub-score .big'))} điểm`;
      }
      if (status === 'done') return;
      fails = 0;
    } catch { wait = Math.min(10000, 700 * 2 ** ++fails); }
    setTimeout(() => poll(fails), wait);
  };
  setTimeout(() => poll(0), 700);
}

// Delegated: the source card is replaced when judging ends. Lines are joined by hand because
// innerText drops empty block lines. Without the clipboard API (plain http on a LAN), select the code.
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('.source .copy');
  if (!btn) return;
  const code = btn.closest('.source').querySelector('code');
  const label = btn.lastChild;
  try {
    await navigator.clipboard.writeText([...code.querySelectorAll('.l')].map((l) => l.textContent).join('\n'));
    label.textContent = 'Đã sao chép';
  } catch {
    getSelection().selectAllChildren(code);
    label.textContent = 'Nhấn Ctrl+C để chép';
  }
  say.textContent = label.textContent;
  setTimeout(() => { label.textContent = 'Sao chép'; }, 2000);
});
}
