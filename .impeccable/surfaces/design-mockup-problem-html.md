---
version: 1
slug: "design-mockup-problem-html"
primary_target: "design/mockup/problem.html"
related_targets: ["design/mockup/submission.html"]
---

# Surface: problem page + submission page (Chấm)

Mode: Operate (task UI) with a long-form Read component (the statement). Scope: static HTML/CSS mockups `design/mockup/problem.html` and `design/mockup/submission.html`, states switched by a mockup-only state bar, light + dark, desktop 1440 and phone 390. Audience, job and rules live in PRODUCT.md and design/brief.md.

Memorable moment: watching your submission travel the line, test by test, and seeing exactly which subtask line broke.

## Direction contract

THESIS: Judging is a journey. A submission travels one trunk line and branches into one line per subtask; every test is a station, and you see exactly where the journey stopped and why. It refuses the category default: a flat table of test rows on a separate page.

OWN-WORLD: Dark = midnight-enamel ground (#0b1230 family) with porcelain ink; light = porcelain-day ground with midnight ink. Line inks carry meaning only: green AC, amber TLE/MLE, scarlet WA/RE/CE, cobalt for the user's own action (buttons, links, focus, the current station). 1px hairlines, 8px controls, 12px panels, Linear-grade spacing restraint. Be Vietnam Pro for UI and body; Barlow Semi Condensed uppercase, tracked, for station labels, panel headings, verdict codes and the wordmark; STIX Two italic for math; JetBrains Mono only for code and test I/O. The logo is an interchange ring.

STORY: The student reads the statement, writes code beside it, submits, watches the line extend station by station, sees which subtask line broke (verdict, time against the limit, a diff on public samples), and resubmits without leaving the page. The submission page is the full itinerary: diagram, per-test rows on a route strip, source code, compiler output.

FIRST VIEWPORT: Problem page, desktop 1440. Top bar 56px: ring wordmark, nav (Bài tập, Bài nộp, Contest, Bảng xếp hạng), search, avatar. Left column: statement, max 66ch. Right column 640px: editor toolbar (language select, upload), code area filling the height, action bar with the cobalt "Nộp bài" on the right, then the result panel: trunk-and-branch diagram, one branch per subtask, score at the right. Contest state adds a 44px strip under the top bar: contest name, problems as stations A–E with solved state, countdown. Primary action: "Nộp bài", bottom right of the editor.

FORM: Midnight transit diagram, the dealt challenger (competitive) chosen by the user in round 2; seed:d68e5f028c161e8d. Signature interaction: the line extends station to station as tests land; the current station pulses cobalt; a failure turns the rest of that branch dashed (suspended, tests skipped). Motion grammar: one orchestrated draw, ~240ms ease-out per segment; reduced motion = instant.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
