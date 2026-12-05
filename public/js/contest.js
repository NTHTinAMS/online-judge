// Contest countdown in the strip, and the live scoreboard refresh.
{
// The server's clock decides the phase: offset the client clock by data-now so a fast or
// slow student clock neither shows the wrong time nor reloads in a loop at zero.
const pad = (n) => String(n).padStart(2, '0');
const clock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; };
const el = document.querySelector('.contest-clock[data-now]');
if (el) {
  const start = +el.dataset.start, end = +el.dataset.end, skew = +el.dataset.now - Date.now();
  const target = +el.dataset.now < start ? start : +el.dataset.now < end ? end : null; // null: already ended, keep the server text
  if (target) {
    const b = el.querySelector('b');
    const tick = () => {
      const left = target - (Date.now() + skew); // recomputed from absolute time: background tabs throttle timers
      if (left <= 0) { clearInterval(timer); location.reload(); return; }
      b.textContent = clock(left);
    };
    const timer = setInterval(tick, 1000);
    tick();
  }
}

// Scoreboard: refresh #board every 15 s while running. 404 or a finished contest stops it;
// 5xx and network errors back off and retry. Only a changed board is swapped, keeping the
// sideways scroll on phone.
const POLL = 15000;
if (document.getElementById('board')?.dataset.state === 'running') {
  const poll = async (fails) => {
    let wait = POLL;
    try {
      const r = await fetch(`${location.pathname}/body${location.search}`, { cache: 'no-store' });
      if (r.status === 404) return;
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const tpl = document.createElement('template');
      tpl.innerHTML = await r.text();
      const next = tpl.content.firstElementChild, cur = document.getElementById('board');
      if (cur.outerHTML !== next.outerHTML) {
        const x = cur.querySelector('.board-wrap')?.scrollLeft ?? 0;
        cur.replaceWith(next);
        const wrap = next.querySelector('.board-wrap');
        if (wrap) wrap.scrollLeft = x;
      }
      if (next.dataset.state !== 'running') return;
      fails = 0;
    } catch { wait = Math.min(5 * 60000, POLL * 2 ** ++fails); }
    setTimeout(() => poll(fails), wait);
  };
  setTimeout(() => poll(0), POLL);
}
}
