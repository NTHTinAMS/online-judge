# Design brief: Chấm (online judge, inspired by DMOJ)

Confirmed in the onedesign grill, 2026-12-05. ★ = accepted Claude's recommendation.

## Product and people
- An online judge for one class or club, inspired by DMOJ. A teacher (problem setter role) posts problems; tens to a few hundred students solve them and sit internal contests. ★
- Working name: **Chấm** (header wordmark; may change).
- UI language: Vietnamese only. Problem statements may be in Vietnamese or English. ★
- Students self-register. Setters create problems, upload test data as .zip and create contests (optionally gated by an invite code) through a simple admin page. The admin page is out of mockup scope. ★

## Scope (v1)
- Keep: problem list, problem page, submit + judging, submissions list (mine / everyone), contests (ICPC or IOI) + scoreboard, minimal profile (name + solved problems). ★
- Cut: rating, blog/announcements, comments, organizations, tickets, editorials. ★
- Languages: C++ (17/20) and Python 3 only.

## Core flow and rules
- Submit on the problem page itself: statement left, code editor right (collapsible), plus file upload. On phones the editor sits below the statement.
- After submit, results appear in a panel under the editor; tests tick in one by one. The panel links "Xem chi tiết" to the full submission page (code, per-subtask breakdown, compiler output). The submissions list opens the same page. ★
- Every problem is scored by subtasks with points (IOI style). ICPC contests count only full-score problems, plus penalty time. ★
- Verdicts: AC, WA, TLE, MLE, RE, CE, IE; plus queued and judging. Per test: verdict, time, memory.
- Failing a sample test shows input, expected output and the user's output (diff). Hidden tests show verdict, time, memory only.
- Everyone sees everyone's submission results (verdict, time, language); code is visible only to its author. During a contest, other people's submissions are hidden entirely until it ends.

## Content
- Statement: title, limits (time, memory), legend, LaTeX math, optional images, input format, output format, 1–3 sample tests, subtasks with points and constraints.
- Mockup uses one real mid-size problem with formulas and 2 subtasks.

## Screens in scope
1. **Problem page** (`design/mockup/problem.html`). States: normal; inside a contest (timer bar, contest name); logged out (statement readable, submit becomes "Đăng nhập để nộp"); judging (result panel, tests ticking in).
2. **Submission page** (`design/mockup/submission.html`). States: judging; finished with partial score (subtask 1 passed, subtask 2 TLE, a failing sample shows a diff); compile error (compiler message). ★
3. **Contest scoreboard** (`design/mockup/scoreboard.html`), added after the first review at the user's request. States: ICPC live (with first solves, wrong attempts, judging cells and the viewer's row), IOI finished, and empty (contest just started).
- Both: light and dark (dark follows system by default), desktop and phone. States switch via a small state bar on the mockup, not separate files. ★

## Visual direction
- Base: inspired by Linear (crisp, restrained, strong type), adapted; must not pass as Linear. ★
- Font must cover Vietnamese diacritics.
- Mode: Operate (task UI) with a long-form Read component (the statement).

## Problems found and fixed
- Submitting on the problem page and then redirecting would lose the statement and the code being edited → results stream inline; the full submission page is for details only.
- No one created accounts or problems → students self-register; setters use an admin page.

## Build spec (For Claude)

Confirmed in the /oneshot grill, 2026-12-05. The user waived the plan-approval stop ("làm từ đầu đến cuối").

### Scope cuts
- No scoreboard freeze. No scoreboard pagination (boards render whole). The submissions list is paginated (50 per page).
- Rejudge: one manual "Chấm lại tất cả" button per problem on the admin page. New submissions always judge before rejudges (queue order: `rejudge ASC, id ASC`).
- No virtual contests. No "run samples".

### Stack
- Node.js (v26) plain JavaScript ESM, no server dependencies, no build step. `node:http`, `node:sqlite`, `node:crypto` (scrypt), `node:zlib` (zip reading), `node:test`.
- Server-rendered HTML via template strings. Small client JS for: the editor textarea, submit, polling, the contest countdown, theme.
- Static assets self-hosted under `public/` (the mockup CSS adapted, the 4 fonts as woff2 with Vietnamese + Latin subsets, KaTeX).

### Judge
- Sandbox: Docker. One container per submission (`--network none`, `--memory`, `--cpus 1`, `--pids-limit`, `--read-only` with a tmpfs work dir). Image: Debian slim + g++ + python3 + GNU time + testlib.h.
- A runner script inside the container compiles once, then runs every test in order, measuring time and peak memory per test, and stops a subtask at its first failure (later tests in that subtask = skipped).
- Sequential: one submission judged at a time. Queue = `submissions.status` in SQLite. On start, rows stuck in `judging` go back to `queued`. Docker failure → IE.
- Limits: compile 10 s; `g++ -O2 -std=c++17|c++20`; Python 3 with no time multiplier; source ≤ 64 KB; output > 64 MB → WA; at most 1 queued/judging submission per user. Time and memory limits are set per problem.
- Checker: optional `checker.cpp` at the zip root, compiled at upload (compile error rejects the upload). testlib convention: called as `checker input user_output answer`; exit 0 = AC, 1/2/7 = WA, anything else (3 = checker failure) = IE; the first stderr line is a note shown on sample tests. testlib.h available. With no checker: token-by-token comparison.
- Sandbox detail: tests are mounted under root-only `/secret`; compile and run as uid 65534; every uid-65534 process is killed after each test. ICPC: CE and IE add no penalty.
- Live results: the browser polls the submission JSON every ~700 ms until finished.

### Data
- Test zip: each top-level folder is one group, ordered by name; `sample/` (or a folder named `sample*`) is the "Ví dụ" group worth 0 points. Tests are `N.in`/`N.out` pairs, ordered numerically. After upload, the admin page lists the groups found, each with a points field and a constraints note. Sample tests appear in the statement automatically.
- Statement: separate fields (legend, input, output, notes), each in a Markdown subset (paragraphs, **bold**, *italic*, `code`, lists, images) plus `$…$` / `$$…$$` math rendered with KaTeX. Always HTML-escaped. Images uploaded on the admin page.
- Editor: `<textarea>` in JetBrains Mono (Tab inserts spaces, Ctrl+Enter submits, draft in localStorage per problem+language), plus file upload. The submission page shows code with read-only highlighting. The sample diff marks the first differing line.

### Accounts and contests
- Register with username, full name and password (scrypt). Session cookie (HttpOnly, SameSite=Lax). No email. `node cli.js setter <username>` grants the setter role. Setters reset student passwords on the admin page.
- Problems have a `public` flag. Contest problems are hidden from non-participants; during a contest only joined participants (invite code if set) can open them; after the contest the setter turns them public by hand.
- Contest submissions are tagged with the contest. Others' contest submissions are hidden until the contest ends.
- Global "Bảng xếp hạng": users ranked by the number of problems with a full-score submission.
