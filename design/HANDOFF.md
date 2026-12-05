# Onedesign handoff
kind: new
product-root: Projects/online-judge

## Read first
- PRODUCT.md, DESIGN.md, design/brief.md, design/mockup/*.html (problem, submission, scoreboard; shared styles.css)
- .impeccable/design.json (token sidecar), .impeccable/surfaces/design-mockup-problem-html.md (direction contract)

## Settled (do not re-ask)
- Product: "Chấm" (working name). It is a DMOJ-inspired online judge for one class or club. A teacher (the setter) posts problems; tens to a few hundred students solve them and take part in internal contests. The UI is Vietnamese only.
- Users: students self-register. Setters create problems, upload test data as a .zip and create contests (optionally with an invite code) on a simple admin page.
- Scope v1:
  - Problem list, problem page, submit and judging, submissions list (mine / everyone), contests (ICPC or IOI) with a scoreboard, and a minimal profile (name plus solved problems).
  - Cut: rating, blog/announcements, comments, organizations, tickets, editorials, and "run samples".
- Languages: C++17/20 and Python 3 only.
- Scoring:
  - Every problem is scored by subtasks with points.
  - The samples are a separate "Ví dụ" group worth 0 points.
  - Within a subtask, every test after the first failure is skipped. The UI draws these as a dashed, suspended line.
  - ICPC counts only full-score problems. Penalty is the solve minute plus 20 minutes per earlier wrong attempt. Ties share a rank.
  - IOI sums the best score per problem.
- Visibility:
  - Everyone sees everyone's verdict, time and language.
  - Code is visible only to its author.
  - During a contest, other people's submissions are hidden until it ends.
  - A failing sample test shows input, expected output and the user's output. Hidden tests show verdict, time and memory only.
- Submit flow:
  - The user submits from the problem page: statement on the left, editor on the right (below the statement on phone), plus file upload.
  - Results stream into a panel under the editor, test by test.
  - "Xem chi tiết" opens the full submission page.
- Screens designed:
  - Problem page: normal, contest, logged out and judging states.
  - Submission page: judging, partial (TLE), wrong answer on a sample (with diff) and compile error states.
  - Contest scoreboard: ICPC live, IOI finished and empty states.
  - All screens come in light and dark (dark follows the system by default) and in desktop and phone layouts (breakpoint 900px).
- Visual direction:
  - A midnight transit diagram, crisp and restrained in a Linear-inspired way, without passing as Linear.
  - Fonts: Be Vietnam Pro for the UI, Barlow Semi Condensed for signage, STIX Two Text italic for math, and JetBrains Mono for code only, with ligatures off.
  - Line inks carry meaning only: green for AC, amber for TLE/MLE, scarlet for WA/RE/CE, and cobalt for the user's own action or the current item.
  - A verdict is never shown by colour alone.
  - The signature is the test network (trunk, branches, stations), the per-test strip with its rail, and the contest line.

## Still open for /oneshot
- Stack, data model, judge/sandbox architecture and the queue. The design does not decide them; follow the user's global preference for the lightest viable stack.
- Logic and non-UI behaviour: auth, the admin page (not mocked), test-data zip format, compile/run limits and live result streaming (websocket vs polling).
- Rendering: LaTeX math in statements (KaTeX or similar; the mockup hand-sets math in STIX). The code editor component and the diff view.
- Self-host the four fonts instead of loading Google Fonts.
- Not mocked; build these from DESIGN.md components:
  - the problem list
  - the submissions list
  - the contest list
  - the global "Bảng xếp hạng" nav page (users ranked by solved count)
  - the profile
  - login/register
  - the admin page
- Not decided: scoreboard freeze in the last minutes, pagination for large boards, and whether rejudging is needed.

## Mockup contract
The mockup is the visual reference, not code to ship. The build may reuse its CSS and design tokens; it must match its layout, type, color and states. The radio "mockbar" and the `.st`/`:has()` state switching are mockup machinery only and must not ship.
