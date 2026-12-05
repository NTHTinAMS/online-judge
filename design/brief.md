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
