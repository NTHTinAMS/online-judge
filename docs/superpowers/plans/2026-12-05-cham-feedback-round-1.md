# Chấm — Feedback Round 1 Plan

> For agentic workers: executed with superpowers:subagent-driven-development, one task at a time, TDD. Same Global Constraints as `docs/superpowers/plans/2026-12-05-cham-online-judge.md` (read its "Global Constraints" section; it still binds). That plan file is read-only.

**Goal:** Fix the issues the user found while testing by hand (Vietnamese feedback, 2026-12-05) and add the features they asked for.

**User feedback → task:**
- Zip upload showed only 2 subtasks (their `sub2/` folder is empty; parser drops it and relabels `sub3` as "Subtask 2") → Task 11.
- Problem page: the "Dữ liệu vào" section has no bordered box; admin: "gom hết đống này vào" (merge the four statement textareas, each with its own "Xem trước"); markdown `##` headings don't work → Task 11.
- Code editor: no resize; no syntax colours → Task 12.
- Admin: page will drown in lists (problems, contests, users, submissions) → split it; admin needs to act on submissions (delete, change, rejudge…); contest form needs search/suggestions when picking problems → Task 13.

---

### Task 11: Zip subtask labels, single-statement editor, fuller markdown

**Files:** Modify `src/testdata.js`, `src/zip.js` (only if needed to see empty folders), `src/markdown.js`, `src/db.js` (one idempotent data migration), `src/routes/admin.js`, `src/views/admin.js`, `src/views/problem.js`, `public/css/app.css`, `public/js/admin.js`; tests in `test/content.test.js`, `test/admin.test.js`, `test/problem.test.js`.

**Decisions:**
- Group label comes from the folder name when it carries a number: `sub3`, `subtask3`, `subtask_3`, `Subtask 3` → "Subtask 3". Folders without a number keep sequential numbering after the highest numbered one. `sample*` → "Ví dụ" as before.
- An empty group folder (directory entry with no `N.in/N.out` pairs) is skipped, and the upload response carries `warnings: ["Thư mục sub2 không có test nào nên bị bỏ qua"]`, shown in the admin page next to the groups table. (A 0-test group must never exist: it would award free points.)
- One statement field. The admin form has ONE markdown textarea "Đề bài" (large, monospace) with ONE "Xem trước" toggle that shows the rendered statement in place (edit / preview tabs, like a single editor), plus a short syntax hint (headings, ```code```, $math$, images). The `input`, `output`, `notes` columns stay in the schema but are no longer edited or rendered; `legend` holds the whole statement.
- Migration in `openDb` (idempotent): for every problem where `input`, `output` or `notes` is non-empty, append to `legend`: `\n\n## Dữ liệu vào\n\n<input>` / `\n\n## Kết quả\n\n<output>` / `\n\n<notes>` (only the non-empty ones), then set those three to ''.
- Markdown additions in `renderMarkdown`: ATX headings `#`…`####` (render `#`/`##` as `<h2>`, `###` as `<h3>`, `####` as `<h4>` — the page's `<h1>` is the problem title), fenced code blocks ```` ``` ```` (content verbatim, escaped, no math/formatting inside, rendered `<pre class="block">` with the sample-box border; keep line breaks), single newlines inside a paragraph become `<br>` (so sample data typed as plain lines keeps its lines), links `[text](url)` with the same URL rule as images (`/files/…` or `http(s)://`, `rel="noopener"`), `---` → `<hr>`. Math stays as is. Everything still escaped (Review Focus 5).
- Problem page statement styles: h2/h3/h4, `pre.block` uses the same bordered box as samples (DESIGN.md).

**Tests (write first):**
- `parseTestZip labels by folder number`: `sub1/1.in,1.out`, `sub3/1.in,1.out`, dir entry `sub2/` → labels `['Subtask 1','Subtask 3']`, `warnings` mentions `sub2`.
- `markdown headings`: `'## Dữ liệu vào'` → contains `<h2>Dữ liệu vào</h2>`; `'#### x'` → `<h4>`.
- `markdown fenced code keeps lines and escapes`: ```` '```\n5 3 2\n<b>\n$x$\n```' ```` → contains `<pre class="block">` with `5 3 2\n&lt;b&gt;\n$x$` and no `katex`.
- `markdown single newline → <br>`; `markdown link allowed/blocked` (`javascript:` stays text).
- `migration merges input/output/notes into legend` (insert a row with all four, reopen DB, check legend has `## Dữ liệu vào` and the others are '', and a second open doesn't duplicate).
- admin form has exactly one statement textarea (`name="legend"`) and no `name="input"`; saving keeps other fields.
- upload test for a zip with an empty `sub2/` dir entry → response `warnings` and groups `sub1`, `sub3` labelled "Subtask 1", "Subtask 3".

Commit `feat: single statement editor, fuller markdown, folder-numbered subtasks`.

### Task 12: Code editor — syntax colours and resizing

**Files:** Modify `src/highlight.js` (split into a pure tokenizer usable in the browser), create `public/js/highlight.js` only if the server can import the same file from `public/` (one implementation, no copy), `public/js/problem.js`, `src/views/problem.js`, `public/css/app.css`; tests in `test/content.test.js` / `test/problem.test.js`.

**Decisions:**
- Syntax colours in the live editor via the overlay technique: a `<pre aria-hidden="true">` with highlighted code under a transparent-text `<textarea>` (caret visible, selection visible), same font/size/line-height/padding/tab-size, scroll synced, re-highlighted on input (requestAnimationFrame). The textarea stays the single source of truth (draft storage, submit, Tab → 4 spaces, Ctrl/Cmd+Enter all unchanged). Language follows the language select (cpp17/cpp20 → C++, py3 → Python). Colours use the existing `kw ty str num cm` classes and tokens, both themes.
- ONE tokenizer shared by the server (`highlight(source, lang) -> SafeHtml`, used on the submission page) and the browser. Keep the server output identical (existing tests must pass).
- Resizing: on desktop a draggable vertical divider between the statement column and the workbench (pointer + keyboard: focusable `role="separator"` with `aria-orientation="vertical"`, `aria-valuenow`, arrow keys move 5%), clamped 30%–70%, persisted in localStorage `cham:split`. The editor height can be dragged by a bottom handle (or CSS `resize: vertical` on the editor wrapper), persisted in `cham:editor-h`. Phone (single column): no divider; editor height handle still works. Reduced motion: no transitions.
- Performance: highlighting a 64 KB source must stay responsive (tokenize in one pass; no per-keystroke work beyond one rAF).

**Tests:** shared tokenizer gives the same server HTML as before for the existing highlight tests; a Python sample marks `def` as `kw` and `# x` as `cm`; problem page contains the overlay `pre` and the separator with `role="separator"`. Browser-verify typing, scrolling a long file, selection, Tab, theme switch, drag + keyboard resize, phone.

Commit `feat: editor syntax colours and resizable workbench`.

### Task 13: Admin split, submissions management, problem picker with suggestions

**Files:** Modify `src/routes/admin.js`, `src/views/admin.js`, `public/js/admin.js`, `public/css/app.css`, `src/views/layout.js` (only if the admin sub-nav needs it); maybe `src/judge.js` (single-submission rejudge helper); tests in `test/admin.test.js`.

**Decisions:**
- `/admin` becomes a short dashboard (counts + links). Separate pages with a shared admin sub-nav (tabs: Bài tập · Contest · Người dùng · Bài nộp): `/admin/problems`, `/admin/contests`, `/admin/users`, `/admin/submissions`. Each list: search box (`q`), 50 per page with the existing `pager`, newest first.
- `/admin/submissions`: filters `problem` (code), `user` (username), `contest` (id), `verdict`; table: #, time, user, problem, contest, lang, verdict chip, score, links to `/submissions/:id`. Actions per row: "Chấm lại" (rejudge one: status queued, rejudge=1, results cleared — reuse the existing rejudge logic), "Xoá" (confirm dialog; deletes the row). Bulk: "Chấm lại tất cả theo bộ lọc" (confirm, shows count). Other admin actions on a submission are decided by the user's answer recorded in the ledger (see controller note) — implement exactly what the brief says.
- Setters see every submission's source on `/submissions/:id` ONLY if the ledger ruling says so (default: no — the spec says code is author-only).
- Contest form problem picker: replace the "one code per line" textarea with an ordered list builder: a search input with suggestions (match code or title, case- and diacritic-insensitive, from the setter's full problem list embedded in the page as JSON or fetched from `GET /admin/problems.json?q=`), Enter/click adds, each added row shows letter, code, title, ↑/↓ and remove buttons (keyboard accessible), a hidden field carries the ordered codes so the existing POST validation (unknown code → 400 naming it, 0-point problem rejected, ≤ 26) still applies. Without JS the textarea still works (progressive enhancement).
- All admin POSTs keep the setter gate and the Origin check; deletes are POST.

**Tests:** non-setter 403 on every new route; `/admin/submissions?problem=X` filters; rejudge-one sets `queued`+`rejudge=1`; delete removes the row and the scoreboard no longer counts it; bulk rejudge count; `/admin/problems?q=` search; pagination after 51 rows; contest form renders the picker with existing problems preselected in order.

Commit `feat: admin sections, submission management, problem picker`.

---

Finish (orchestrator, after Task 13): demo `demo/CAPDOI/` + `node cli.js demo`, `TESTING.md` (Vietnamese manual test guide, covering the new features too), `README.md` (Vietnamese; run + re-setup-after-shutdown guide, 256 MB zip limit, slow-upload note), verification, final report.
