// Admin: markdown preview, test-zip and image upload, live total points.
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
}
