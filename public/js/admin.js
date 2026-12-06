// Admin: markdown preview, test-zip and image upload, live total points, confirm steps, contest problem picker.
{
const code = /\/admin\/problems\/([^/?]+)/.exec(location.pathname)?.[1];
const say = (id, text, bad) => { const el = document.getElementById(id); el.textContent = text; el.style.color = bad ? 'var(--scarlet)' : ''; };

// The preview takes the textarea's place (same height) until the toggle is pressed again.
for (const btn of document.querySelectorAll('[data-preview]')) {
  const ta = document.getElementById(btn.dataset.preview), box = ta.nextElementSibling;
  const show = (preview) => { ta.hidden = preview; box.hidden = !preview; btn.setAttribute('aria-pressed', String(preview)); };
  btn.addEventListener('click', async () => {
    if (!box.hidden) { show(false); return ta.focus(); }
    btn.disabled = true;
    box.style.minHeight = `${ta.offsetHeight}px`;
    box.innerHTML = await fetch('/admin/preview', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ text: ta.value }) })
      .then((r) => (r.ok ? r.text() : Promise.reject())).catch(() => '<p>Không xem trước được.</p>');
    show(true);
    btn.disabled = false;
  });
}

const total = document.getElementById('total');
document.addEventListener('input', (e) => {
  if (total && e.target.matches?.('input.pts')) total.textContent = [...document.querySelectorAll('input.pts')].reduce((s, i) => s + (Number(i.value) || 0), 0);
});

document.getElementById('zip-go')?.addEventListener('click', () => {
  const file = document.getElementById('zip').files[0];
  const log = document.getElementById('zip-log');
  log.hidden = true;
  if (!file) return say('zip-status', 'Chọn một file .zip trước.', true);
  const x = new XMLHttpRequest();
  x.open('POST', `/admin/problems/${code}/tests`);
  x.setRequestHeader('content-type', 'application/zip');
  x.upload.onprogress = (e) => say('zip-status', e.lengthComputable && e.loaded < e.total ? `Đang tải lên… ${Math.round(100 * e.loaded / e.total)}%` : 'Đang xử lý và biên dịch checker…');
  x.onerror = () => say('zip-status', 'Mất kết nối khi tải lên.', true);
  x.onload = () => {
    let j = {};
    try { j = JSON.parse(x.responseText); } catch {}
    if (x.status === 200) {
      const n = j.groups.reduce((s, g) => s + g.tests, 0);
      const q = new URLSearchParams({ msg: `Đã tải lên ${n} test trong ${j.groups.length} nhóm. Nhập điểm cho từng nhóm rồi bấm Lưu.` });
      for (const w of j.warnings ?? []) q.append('warn', w); // the server renders these (escaped) next to the groups table
      location.href = `${location.pathname}?${q}#h-tests`;
    } else {
      say('zip-status', j.error ?? (x.status === 413 ? 'File quá lớn (tối đa 256 MB).' : 'Tải lên thất bại.'), true);
      if (j.log) { log.textContent = j.log; log.hidden = false; }
    }
  };
  x.send(file);
});

document.getElementById('img-go')?.addEventListener('click', async () => {
  const file = document.getElementById('img').files[0];
  if (!file) return say('img-status', 'Chọn một ảnh trước.', true);
  say('img-status', 'Đang tải lên…');
  try {
    const r = await fetch(`/admin/problems/${code}/files?name=${encodeURIComponent(file.name)}`, { method: 'POST', body: file });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return say('img-status', j.error ?? (r.status === 413 ? 'Ảnh quá lớn (tối đa 5 MB).' : 'Tải lên thất bại.'), true);
    const md = document.getElementById('img-md');
    md.value = `![](${j.url})`; md.hidden = false; md.select();
    say('img-status', 'Đã tải lên. Dán đoạn Markdown này vào đề:');
  } catch { say('img-status', 'Mất kết nối khi tải lên.', true); }
});

// Destructive buttons and forms carry data-confirm; confirm() is native, so it works by keyboard.
document.addEventListener('submit', (e) => {
  const m = e.submitter?.dataset.confirm ?? e.target.dataset.confirm;
  if (m && !confirm(m)) e.preventDefault();
});

// Contest problem picker over the "one code per line" textarea, which stays the submitted field.
const ta = document.querySelector('textarea[data-picker]');
if (ta) {
  const all = JSON.parse(ta.dataset.picker), byCode = new Map(all.map((p) => [p.code, p]));
  const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('đ', 'd');
  const svg = (n) => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const letter = (i) => String.fromCharCode(65 + i);
  let codes = ta.value.split('\n').map((s) => s.trim().toUpperCase()).filter(Boolean), matches = [], active = -1;

  const box = document.createElement('div');
  box.className = 'picker';
  box.innerHTML = `<div class="pick-search">${svg('search')}<input class="input" id="pick-q" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="pick-list" autocomplete="off" spellcheck="false" placeholder="Gõ mã hoặc tên bài rồi nhấn Enter">
    <ul class="pick-list" id="pick-list" role="listbox" aria-label="Bài tập gợi ý" hidden></ul></div>
    <p class="field-err" id="pick-err" hidden>${svg('alert')}<span></span></p>
    <ol class="pick-rows" aria-label="Các bài trong contest"></ol><p class="pick-empty hint">Chưa có bài nào.</p><p class="sr" role="status" id="pick-say"></p>`;
  ta.after(box);
  ta.hidden = true;
  const q = box.querySelector('#pick-q'), list = box.querySelector('#pick-list'), rows = box.querySelector('.pick-rows'), say = (t) => { box.querySelector('#pick-say').textContent = t; };
  const err = box.querySelector('#pick-err'), refuse = (t) => { err.lastChild.textContent = t; err.hidden = false; say(t); }; // visible copy; the status line still announces it
  for (const a of ['aria-describedby', 'aria-invalid']) if (ta.hasAttribute(a)) q.setAttribute(a, ta.getAttribute(a));
  document.querySelector(`label[for="${ta.id}"]`).htmlFor = q.id;
  const hint = document.getElementById(`hint-${ta.name}`);
  if (hint) hint.textContent = 'Tìm theo mã hoặc tên bài (không cần dấu). ↑/↓ để chọn, Enter để thêm. Thứ tự trong danh sách là A, B, C…';

  const close = () => { list.hidden = true; q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant'); active = -1; };
  const mark = (i) => {
    active = i;
    list.querySelectorAll('[role=option]').forEach((o, j) => o.setAttribute('aria-selected', String(j === i)));
    if (i < 0) return q.removeAttribute('aria-activedescendant');
    q.setAttribute('aria-activedescendant', `pick-o${i}`);
    document.getElementById(`pick-o${i}`).scrollIntoView({ block: 'nearest' });
  };
  const suggest = () => {
    const f = fold(q.value.trim());
    if (!f) return close();
    matches = all.filter((p) => !codes.includes(p.code) && fold(`${p.code} ${p.title}`).includes(f)).slice(0, 8);
    list.replaceChildren(...matches.map((p, i) => {
      const li = document.createElement('li');
      li.id = `pick-o${i}`; li.setAttribute('role', 'option'); li.className = 'pick-opt';
      if (!p.pts) li.setAttribute('aria-disabled', 'true');
      li.innerHTML = '<b></b><span></span><small></small>';
      li.children[0].textContent = p.code; li.children[1].textContent = p.title; li.children[2].textContent = p.pts ? `${p.pts} điểm` : 'Chưa có điểm';
      li.addEventListener('mousedown', (e) => { e.preventDefault(); add(i); }); // keep focus in the input
      return li;
    }));
    if (!matches.length) list.innerHTML = '<li class="pick-none" role="option" aria-disabled="true">Không có bài nào khớp</li>';
    list.hidden = false;
    q.setAttribute('aria-expanded', 'true');
    mark(matches.length ? 0 : -1);
  };
  const render = (focus) => {
    ta.value = codes.join('\n');
    rows.replaceChildren(...codes.map((c, i) => {
      const li = document.createElement('li');
      li.className = 'pick-row';
      li.innerHTML = `<span class="pick-letter" aria-hidden="true"></span><b class="pick-code"></b><span class="pick-title"></span>
        <button class="btn btn-ghost btn-icon btn-sm" type="button" data-act="up">${svg('up')}</button><button class="btn btn-ghost btn-icon btn-sm" type="button" data-act="down">${svg('down')}</button><button class="btn btn-ghost btn-icon btn-sm" type="button" data-act="remove">${svg('x')}</button>`;
      li.children[0].textContent = letter(i); li.children[1].textContent = c; li.children[2].textContent = byCode.get(c)?.title ?? 'Không có bài tập nào mã này';
      const [up, down, rm] = li.querySelectorAll('button');
      up.setAttribute('aria-label', `Đưa ${c} lên`); down.setAttribute('aria-label', `Đưa ${c} xuống`); rm.setAttribute('aria-label', `Bỏ ${c}`);
      up.disabled = i === 0; down.disabled = i === codes.length - 1;
      return li;
    }));
    box.querySelector('.pick-empty').hidden = codes.length > 0;
    if (focus) {
      const btns = rows.children[focus.row]?.querySelectorAll('button');
      const b = btns && ([...btns].find((x) => x.dataset.act === focus.act && !x.disabled) ?? [...btns].find((x) => !x.disabled));
      (b ?? q).focus();
    }
  };
  const add = (i) => {
    const p = matches[i];
    if (!p) return;
    if (!p.pts) return refuse(`Bài ${p.code} chưa có điểm: hãy tải bộ test và đặt điểm trước.`);
    if (codes.length >= 26) return refuse('Một contest có tối đa 26 bài (A–Z).');
    err.hidden = true;
    codes.push(p.code);
    q.value = '';
    close();
    render();
    say(`Đã thêm ${p.code} là bài ${letter(codes.length - 1)}.`);
  };

  q.addEventListener('input', suggest);
  q.addEventListener('blur', close);
  q.addEventListener('keydown', (e) => {
    const open = !list.hidden && matches.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.hidden) return suggest();
      if (open) mark((active + (e.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length);
    } else if (e.key === 'Enter') {
      e.preventDefault(); // never submits the contest form from the search box
      if (open && active >= 0) add(active);
    } else if (e.key === 'Escape' && !list.hidden) { e.preventDefault(); close(); }
  });
  rows.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const i = [...rows.children].indexOf(b.closest('li')), c = codes[i], act = b.dataset.act;
    if (act === 'remove') {
      codes.splice(i, 1);
      render({ row: Math.min(i, codes.length - 1), act: 'remove' });
      return say(`Đã bỏ ${c}.`);
    }
    const j = act === 'up' ? i - 1 : i + 1;
    [codes[i], codes[j]] = [codes[j], codes[i]];
    render({ row: j, act });
    say(`${c} giờ là bài ${letter(j)}.`);
  });
  render();
}
}
