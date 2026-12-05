import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verdictChip, verdictLabel, langLabel, timeAgo, formatTime, pager, emptyState, contestStrip, initials } from '../src/views/components.js';

test('labels and formatting', () => {
  assert.equal(verdictLabel('TLE'), 'Quá thời gian');
  assert.equal(verdictLabel('judging'), 'Đang chấm');
  assert.equal(langLabel('py3'), 'Python 3');
  assert.equal(initials('Nguyễn Minh Anh'), 'MA');
  assert.equal(initials('an_01'), 'A');
  assert.equal(formatTime(Date.UTC(2026, 11, 5, 7, 5)), '14:05 05/12/2026');
  const now = Date.UTC(2026, 11, 5, 12);
  assert.equal(timeAgo(now - 30e3, now), 'vừa xong');
  assert.equal(timeAgo(now - 5 * 60e3, now), '5 phút trước');
  assert.equal(timeAgo(now - 3 * 3600e3, now), '3 giờ trước');
});

test('verdict chip states', () => {
  assert.match(String(verdictChip({ status: 'done', verdict: 'AC', score: 100 })), /class="vchip ok"[^]*AC[^]*Chấp nhận/);
  assert.match(String(verdictChip({ status: 'done', verdict: 'TLE', score: 40 })), /vchip part[^]*TLE[^]*Đúng một phần/);
  assert.match(String(verdictChip({ status: 'done', verdict: 'WA', score: 0 })), /vchip bad[^]*WA[^]*Sai kết quả/);
  assert.match(String(verdictChip({ status: 'judging' })), /vchip run[^]*Đang chấm/);
});

test('pager and empty state', () => {
  assert.equal(String(pager({ page: 1, pages: 1, href: (n) => `?page=${n}` })), '');
  const p = String(pager({ page: 2, pages: 9, href: (n) => `?page=${n}` }));
  assert.match(p, /href="\?page=1"/);
  assert.match(p, /aria-current="page"[^>]*>2</);
  assert.match(p, /href="\?page=9"/);
  assert.match(String(emptyState('Chưa có <bài>', { href: '/x', label: 'Thêm' })), /Chưa có &lt;bài&gt;[^]*href="\/x"/);
});

test('contest strip', () => {
  const now = Date.UTC(2026, 11, 5, 3);
  const s = String(contestStrip({
    contest: { id: 7, name: 'Giữa kỳ <I>', format: 'icpc', start_at: now - 3600e3, end_at: now + 3600e3 },
    problems: [{ letter: 'A' }, { letter: 'B' }, { letter: 'C' }, { letter: 'D' }],
    statuses: { A: { state: 'solved' }, B: { state: 'tried', n: 2 }, D: { state: 'pend' } },
    currentLetter: 'C', now,
  }));
  assert.match(s, /Giữa kỳ &lt;I&gt;/);
  assert.match(s, /class="cstop solved"><a href="\/contests\/7\/problem\/A" aria-label="A · Đã giải"/);
  assert.match(s, /class="cstop tried"><a [^>]*aria-label="B · Sai 2 lần"[^>]*data-n="2"/);
  assert.match(s, /class="cstop here"><a [^>]*aria-current="page"[^>]*aria-label="C · Bài đang xem"/);
  assert.match(s, /class="cstop pend"><a [^>]*aria-label="D · Đang chấm"/);
  assert.match(s, /data-end="\d+"/);
  assert.match(s, /Còn lại <b>01:00:00<\/b>/);
  const ioi = String(contestStrip({
    contest: { id: 8, name: 'IOI', format: 'ioi', start_at: now - 7200e3, end_at: now - 3600e3 },
    problems: [{ letter: 'A' }, { letter: 'B' }], statuses: { A: { state: 'solved', n: 100 }, B: { state: 'tried', n: 40 } }, now,
  }));
  assert.match(ioi, /aria-label="A · 100 điểm"/);
  assert.match(ioi, /aria-label="B · 40 điểm"[^>]*data-n="40"/);
  assert.match(ioi, /Đã kết thúc/);
});
