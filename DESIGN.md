---
name: Chấm
description: A class-sized online judge drawn as a midnight transit diagram; every submission is a journey down the line.
colors:
  bg: "#f4f5f8"
  bg-night: "#0b1230"
  bg-sunk: "#fbfbfd"
  bg-sunk-night: "#08102a"
  panel: "#ffffff"
  panel-night: "#0e1837"
  raise: "#eceef4"
  raise-night: "#142046"
  rule: "#e0e3eb"
  rule-night: "#1d2a54"
  rule-2: "#cbd0dd"
  rule-2-night: "#2b3a6c"
  ink: "#0b1230"
  ink-night: "#f3f2ec"
  ink-2: "#353e5e"
  ink-2-night: "#c4c9db"
  ink-3: "#5c6584"
  ink-3-night: "#8c95b5"
  ink-4: "#9ba2b9"
  ink-4-night: "#56618c"
  green: "#127540"
  green-night: "#36b874"
  amber: "#d99a12"
  amber-night: "#f2b232"
  amber-ink: "#8f5d00"
  amber-ink-night: "#f2b232"
  scarlet: "#bf2e21"
  scarlet-night: "#ee5545"
  cobalt: "#2a5bea"
  cobalt-night: "#4a78ff"
  cobalt-ink: "#2453d6"
  cobalt-ink-night: "#93b1ff"
  on-cobalt: "#ffffff"
  on-cobalt-night: "#08102a"
  station: "#ffffff"
  station-night: "#0b1230"
  green-soft: "rgba(23, 134, 74, .10)"
  green-soft-night: "rgba(54, 184, 116, .13)"
  amber-soft: "rgba(180, 119, 0, .11)"
  amber-soft-night: "rgba(242, 178, 50, .13)"
  scarlet-soft: "rgba(207, 54, 40, .09)"
  scarlet-soft-night: "rgba(238, 85, 69, .13)"
  cobalt-soft: "rgba(42, 91, 234, .10)"
  cobalt-soft-night: "rgba(74, 120, 255, .16)"
  code-kw: "#6b3fd4"
  code-kw-night: "#a9b6ff"
  code-ty: "#1f6fa8"
  code-ty-night: "#7fc6ee"
  code-str: "#127540"
  code-str-night: "#8fd8a8"
  code-num: "#b4590c"
  code-num-night: "#f4b07a"
  code-cm: "#687089"
  code-cm-night: "#7f8ab3"
typography:
  display:
    fontFamily: "Barlow Semi Condensed, Be Vietnam Pro, sans-serif"
    fontSize: "44px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.01em"
  headline:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "30px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  wordmark:
    fontFamily: "Barlow Semi Condensed, Be Vietnam Pro, sans-serif"
    fontSize: "20px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.06em"
  score:
    fontFamily: "Barlow Semi Condensed, Be Vietnam Pro, sans-serif"
    fontSize: "26px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.02em"
  reading:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.75
  body:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.6
    fontFeature: "\"tnum\" 1"
  meta:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Barlow Semi Condensed, Be Vietnam Pro, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.07em"
  section-heading:
    fontFamily: "Barlow Semi Condensed, Be Vietnam Pro, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.09em"
  station-tag:
    fontFamily: "Barlow Semi Condensed, Be Vietnam Pro, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.06em"
  math:
    fontFamily: "STIX Two Text, Times New Roman, serif"
    fontSize: "1.08em"
    fontWeight: 400
    lineHeight: 1
  code:
    fontFamily: "JetBrains Mono, ui-monospace, Consolas, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.75
    fontFeature: "\"calt\" 0, \"liga\" 0"
rounded:
  mark: "3px"
  key: "4px"
  tab: "6px"
  control: "8px"
  card: "10px"
  panel: "12px"
  station: "9999px"
components:
  button-primary:
    backgroundColor: "{colors.cobalt}"
    textColor: "{colors.on-cobalt}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "#244ec9"
  button-secondary:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "36px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink-3}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "36px"
  button-ghost-hover:
    backgroundColor: "{colors.raise}"
    textColor: "{colors.ink}"
  input-search:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink-3}"
    typography: "{typography.meta}"
    rounded: "{rounded.control}"
    padding: "0 10px"
    height: "34px"
    width: "260px"
  select:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 10px 0 12px"
    height: "32px"
  verdict-chip-accepted:
    backgroundColor: "{colors.green-soft}"
    textColor: "{colors.green}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "30px"
  verdict-chip-partial:
    backgroundColor: "{colors.amber-soft}"
    textColor: "{colors.amber-ink}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "30px"
  verdict-chip-failed:
    backgroundColor: "{colors.scarlet-soft}"
    textColor: "{colors.scarlet}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "30px"
  verdict-chip-running:
    backgroundColor: "{colors.cobalt-soft}"
    textColor: "{colors.cobalt-ink}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "30px"
  panel:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.panel}"
  top-bar:
    backgroundColor: "{colors.bg}"
    textColor: "{colors.ink-3}"
    padding: "0 20px"
    height: "56px"
---

# Design System: Chấm

## Overview

**Creative North Star: "The Midnight Transit Diagram"**

Judging is a journey. A submission rides one trunk line, the trunk branches into one line per test group, and every test is a station. The student sees exactly where the journey stopped and why. The whole system serves that picture: the ground is either midnight enamel with porcelain ink, or porcelain day with midnight ink, and almost every saturated colour on screen is line ink that means something. The two exceptions are the green and cobalt stubs of the interchange-ring wordmark and the syntax colours inside code.

The base is Linear-grade restraint, adapted so it cannot pass as Linear. Surfaces are flat and separated by 1px hairlines. Controls are compact (36px buttons, 8px corners), spacing is quiet, and type does the hierarchy. The transit material shows up in a few exact places: the interchange-ring wordmark, the condensed uppercase signage face, the contest problems drawn as stations, and above all the test network. That restraint is the point. Signage is for labels and verdicts, never for running text.

Density follows the task. The statement is a calm long-form read (16px, 66ch). The workbench beside it is a tight operating surface. The submission page is the full itinerary: a large network map, a per-test strip that runs on a rail, the source code and the compiler output.

**Key Characteristics:**
- Two complete themes from one token set: porcelain day (light) and midnight (dark). The default follows the system preference, and the user can override it.
- Line inks carry meaning and nothing else: green AC, amber TLE/MLE, scarlet WA/RE/CE, cobalt for the user's own action and the current station. The wordmark's ring stubs are the one non-semantic use.
- Verdicts are never shown by colour alone. Every verdict carries a signage code (AC, TLE, WA, CE) or a text label, and failing stations change shape as well as colour.
- Four faces, each with one job: Be Vietnam Pro for UI and reading, Barlow Semi Condensed for signage, STIX Two Text italic for math, JetBrains Mono for code and I/O only.
- Flat surfaces with tonal layers and hairlines. There are no shadows.

## Colors

A cool, nearly colourless ground (blue-grey porcelain by day, deep enamel navy by night) carries four line inks that only ever mean a verdict or the user's own action.

### Primary
- **Interchange Cobalt** (`cobalt`): the user's own action and position. Use it for the primary button ("Nộp bài"), the active-nav underline, focus outlines, the station that is running now, the pulse ring, and the "you are here" stop in the contest line. **Cobalt Ink** (`cobalt-ink`) is the text form, used for links, running-state labels and the avatar initials. It is a separate token because the stroke colour is too light for text at night.

### Secondary (the verdict line inks)
- **Line Green** (`green`): Accepted. Use it for accepted track segments, accepted branch scores, solved contest stations, the accepted verdict chip and diff insertions. It also serves as the string colour in code in light theme.
- **Signal Amber** (`amber`): time and memory limits (TLE/MLE). It is used for strokes and fills only: the failing station, its segment and the time bar. **Amber Ink** (`amber-ink`) is the text form. At night the two collapse to the same value, so the split matters only by day, where `amber` is too light for text.
- **Line Scarlet** (`scarlet`): wrong answer, runtime error and compile error (WA/RE/CE). Use it for failing stations, the error line in the editor, diff deletions, compiler errors and a tried-but-unsolved contest stop.
- **Soft washes** (`green-soft`, `amber-soft`, `scarlet-soft`, `cobalt-soft`): 9–16% alpha tints of the inks. They fill verdict chips, diff marks, the error-line band, the selection colour and the halo around the current contest stop. They are never used on their own as a surface colour.

### Neutral
- **Porcelain Ground / Midnight Enamel** (`bg`, `bg-night`): the page and the top bar. The day ink (`ink`) and the night ground are the same midnight colour. That inversion is the theme.
- **Sunk** (`bg-sunk`): the code editor, sample headers, strip group headers and compiler output. It is the lowest layer.
- **Panel** (`panel`): the workbench, the map, the strip, source and compiler cards, the sample boxes, and the secondary button and field fills.
- **Raise** (`raise`): hover fill on ghost buttons, the selected diff tab and the empty track of the time bar.
- **Hairline / Strong Hairline** (`rule`, `rule-2`): every 1px divider. Use `rule-2` for control borders and for track that is still waiting.
- **Ink ramp** (`ink`, `ink-2`, `ink-3`, `ink-4`): headings and values; statement prose; metadata, inactive nav and idle labels; and finally the trunk line, line numbers and the skipped-track dash. `ink-4` is not for text that has to be read.
- **Station** (`station`): the fill inside station rings. It matches the panel by day and the ground by night, so a ring reads as a hole punched in the line.
- **Code syntax** (`code-*`): five muted hues for keyword, type, string, number and comment. Comments are italic.

### Named Rules
**The Meaning-Only Ink Rule.** Green, amber, scarlet and cobalt appear only where they mean AC, TLE/MLE, WA/RE/CE, or "you". No decorative accents, no brand-coloured headers, no tinted cards. There are two carve-outs. The wordmark's green and cobalt ring stubs are identity, the one non-semantic use. Code syntax hues (`code-*`) are their own family, even where one shares a hex with a line ink.

**The Ink-Token Rule.** Amber and cobalt text always uses its `-ink` token. The plain `amber` and `cobalt` are for strokes and fills.

**The Never-Colour-Alone Rule.** Every verdict colour sits next to a signage code or a text label, and a failing station is larger, filled and haloed, not just recoloured.

## Typography

**UI and Body Font:** Be Vietnam Pro (with system-ui, sans-serif)
**Signage Font:** Barlow Semi Condensed (with Be Vietnam Pro, sans-serif), uppercase and tracked
**Math Font:** STIX Two Text italic (with Times New Roman, serif)
**Code Font:** JetBrains Mono (with ui-monospace, Consolas, monospace)

**Character:** Be Vietnam Pro is a clean grotesque with complete Vietnamese diacritics, and it carries everything you read. Barlow Semi Condensed is the station signage: short, uppercase, letter-spaced labels that read like a transit board. STIX italic makes statement math look typeset, and JetBrains Mono stays inside code and test I/O.

### Hierarchy
- **Display** (Barlow 600, 44px, line-height 1, 0.01em): the submission score ("62 / 100"), with the denominator at half size in `ink-3`.
- **Headline** (Be Vietnam Pro 600, 30px, 1.2, -0.02em; 28px on the submission head; 25px on phone): problem and submission titles.
- **Wordmark** (Barlow 700, 20px, 0.06em, uppercase): "CHẤM", next to the interchange ring.
- **Score** (Barlow 600, 26px, 0.02em): the result-panel score. The contest countdown is the same face at 20px and 0.04em.
- **Reading** (Be Vietnam Pro 400, 16px, 1.75, max 66ch; 15.5px on phone): statement prose in `ink-2`.
- **Body** (Be Vietnam Pro 400, 14px, 1.6, tabular numerals): UI default. Controls use 500.
- **Meta** (13px, `ink-3`): breadcrumbs, limits, facts and hints. 12–12.5px is used for the densest metadata.
- **Label** (Barlow 600, 13px, 0.07em, uppercase): branch names (VÍ DỤ, SUBTASK 1), verdict codes (AC, TLE, WA, CE), group headers in the strip.
- **Section heading** (Barlow 600, 13–14px, 0.09em, uppercase): statement sections (Input, Output, Ví dụ) and submission sections.
- **Station tag** (Barlow 600, 11px, 0.06em): the "Test 12" or verdict tag that hangs under a station.
- **Math** (STIX Two Text italic, 1.08em): inline variables and formulas, in `ink` inside `ink-2` prose.
- **Code** (JetBrains Mono 400, 13px, 1.75 in the editor, 1.6–1.7 in samples and diffs): code, test input and output, compiler output, and keyboard hints at 11px/500.

### Named Rules
**The Signage Rule.** Barlow Semi Condensed is always uppercase or numeric, always tracked (0.02–0.09em), and always short: a code, a label, a score, the wordmark. It never sets a sentence.

**The No-Ligature Rule.** Code and I/O turn off `calt` and `liga`. A student must see `!=` and `<=` exactly as they typed them.

**The Mono-Stays-Home Rule.** JetBrains Mono appears only in code, test I/O, compiler output and key hints. Numbers in the UI use Be Vietnam Pro with tabular numerals, and scores use the signage face.

## Layout

**Problem page:** a 56px sticky top bar, then a two-column grid: the statement on the left (fluid, padded 32px 56px, prose capped at 66ch) and a 640px workbench on the right. The workbench is sticky under the top bar and runs the full viewport height. Inside it, top to bottom: a 52px editor toolbar, the code area filling the remaining height, a 60px action bar with the primary button at the far right, and the result panel. A contest adds a 48px strip under the top bar (contest name, the problems as stations A–E, the countdown on the right), and the workbench shifts down to clear it. The contract specified 44px; the build uses 48px.

**Submission page:** a centred column with a maximum width of 1240px, padded 28px 40px. A head row puts title and verdict on the left and the large score with actions on the right. Then the network map at full width, then two columns (roughly 1.05fr : 1fr, with a 24px gap): the per-test strip on the left and the source or compiler card on the right.

**Scoreboard page:** a centred column with a maximum width of 1180px, padded 28px 40px. The contest strip sits above it. A head row puts the crumb, title and contest facts on the left; on the right sit the live or final state and the viewer's own rank. A one-line legend precedes the board card. On phone the board scrolls sideways, while rank and name stay sticky.

**Rhythm:** controls sit on 8px gaps. Panel interiors use 14–22px padding, and the most common padding is 14px. Fixed row heights do the alignment in dense lists: strip rows are 38px, group headers 44px, network branches 48px (60px on the map), and sample headers are 7px 14px. Section breaks inside the statement are 32px; on the submission page they are 30px.

**Phone (below 900px):** the nav and search collapse into a menu button. The grid becomes one column, with the editor under the statement (14 lines tall). The contest strip wraps. Network stations shrink to 18px pitch and the map hides station tags except on TLE, WA and running stations. The strip drops the memory column and time bars, and the diff stacks vertically.

## Elevation & Depth

The system is flat. Depth comes from tonal layers (sunk below ground, panel and raise above it) and from 1px hairlines in `rule`. There are no drop shadows on cards, panels or buttons. Floating layers (menus, popovers, dialogs) are not designed yet. The only `box-shadow` values in the build are zero-offset state rings: a 2px halo in a line ink around a failing or running station, and a 4px `cobalt-soft` halo around the current contest stop. Both are state markers, not elevation.

### Named Rules
**The Hairline-Not-Shadow Rule.** Separate things with a 1px `rule` line or a tonal step, never a shadow. A ring around a station is a state halo with zero offset and is only allowed on stations.

## Shapes

Corners scale with the size of the object. Diff marks use `mark` (3px), keyboard hints `key` (4px), diff tabs `tab` (6px), and every control, chip and field uses `control` (8px). Sample and subtask boxes use `card` (10px), and the major panels (map, strip, source, compiler) use `panel` (12px). The contract named only 8px and 12px; the build added 10px for the statement's inline boxes. Everything on the line is round: stations, the interchange ring, contest stops and the avatar use `station`.

Lines are drawn, not boxed. Track segments are 4px (2px while waiting), and branch spurs and the trunk are 3px SVG strokes with round caps. Skipped track is a dashed line (4px on, 4px off). Arriving track is a cobalt dash (5px on, 4px off) that marches toward the running station. Icons are 16px line icons with a 1.75 stroke and round caps and joins.

## Components

### Buttons
Compact and quiet. Only the primary button is filled.
- **Shape:** gently rounded (`control`, 8px), 36px tall, 14px side padding, 8px icon gap, label in Be Vietnam Pro 500 at 14px.
- **Primary:** a cobalt fill with `on-cobalt` text. It is the "Nộp bài" submit action and the logged-out "Đăng nhập để nộp". A key hint (Ctrl ↵) can sit inside it in mono at 11px. Use one per view.
- **Hover:** the primary darkens to about 86% cobalt mixed with black. Transitions are 150ms on background, border and colour.
- **Secondary:** a panel fill with a 1px `rule-2` border. On hover the border darkens to `ink-4`.
- **Ghost:** no fill, `ink-3` text. On hover the text goes to `ink` over `raise`. Use it for upload, sign-in and the menu button.
- **Disabled:** 45% opacity with a not-allowed cursor.
- **Focus (everywhere):** a 2px cobalt outline with a 2px offset.
- **Link:** `cobalt-ink`, weight 500, underlined on hover with a 3px offset.

### Verdict Chips
- **Style:** 30px tall, 8px corners, 12px padding, weight 600 at 14px. A signage code (13px) leads the sentence: "TLE Đúng một phần · quá thời gian ở test 11".
- **States:** accepted (`green-soft` / `green`), partial (`amber-soft` / `amber-ink`), failed (`scarlet-soft` / `scarlet`), running (`cobalt-soft` / `cobalt-ink`, led by a pulsing cobalt dot instead of a code).

### Cards / Containers
- **Corner Style:** `panel` (12px) for the map, strip, source and compiler; `card` (10px) for samples and subtask tables.
- **Background:** `panel`, with `bg-sunk` headers for samples, strip groups and the diff grid.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** 1px `rule`. Inner splits are 1px `rule` too.
- **Internal Padding:** 18px 22px 22px on the map; 14px 16px on compiler output; 7–10px 14px on sample headers and bodies.

### Inputs / Fields
- **Search:** 260px by 34px, panel fill, 1px `rule` border, 8px corners, a 16px icon, `ink-3` placeholder, and a mono key hint on the right in a 4px-cornered box.
- **Select:** 32px tall, 1px `rule-2` border, 8px corners, 500 weight at 13px, with a trailing chevron.
- **Code area:** a `bg-sunk` field with counter-numbered lines in `ink-4` (52px gutter). An error line gets a `scarlet-soft` band and a scarlet line number.
- **Focus:** the global 2px cobalt outline.

### Navigation
- **Top bar:** 56px, sticky, on the ground colour with a 1px bottom hairline. From the left: the interchange-ring wordmark, then nav links (Be Vietnam Pro 500 at 14px, `ink-3`), then search and the avatar on the right.
- **Active:** `ink` text with a 2px cobalt underline sitting on the hairline. Hover changes only the text to `ink`.
- **Wordmark:** an 18px ring with a 3.5px `ink` stroke. A green stub enters on the left and a cobalt stub leaves on the right, followed by "CHẤM" in the wordmark style.
- **Avatar:** a 30px circle in `cobalt-soft` with `cobalt-ink` initials.
- **Phone:** the nav and search hide, and a ghost menu button appears.

### Test Network (signature)
The result of a submission drawn as a transit line.
- **Structure:** a 3px `ink-4` trunk runs down the left. Each test group branches off with a curved 3px spur and becomes a row. The groups are "Ví dụ" (the samples, worth 0 points) followed by one row per subtask. Each row has a signage label with a score or status under it, and then the stations: one per test, joined by track segments.
- **Branch ink:** the spur takes the group's state. It is `ink-4` while waiting, green when all tests passed, amber or scarlet when the group failed, and cobalt while the group is being judged. The score under the label is green when accepted and `cobalt-ink` while running.
- **Station states:**
  - *wait*: an 8px ring and a 2px track, both in `rule-2`. At rest every station is drawn this way.
  - *ac*: a 10px `station` hole with an `ink` ring on green track.
  - *tle / mle*: a 14px amber station with a `station`-coloured gap and a 2px amber halo, on amber track. Its tag uses `amber-ink`.
  - *wa / re*: the same shape in scarlet.
  - *run*: a 12px cobalt station with a halo, a 26px cobalt pulse ring (1.4s), and a marching cobalt dash on its incoming track. Its tag reads "Test N" in `cobalt-ink`.
  - *skip*: every test after the first failure in a subtask. An 8px `ink-4` ring at 60% opacity on a dashed 2px line.
- **Motion:** as each test lands, the newest track segment draws in from the left over 240ms (cubic-bezier .16, 1, .3, 1). Earlier segments stay put. With reduced motion every animation and transition is off and states appear instantly.
- **Accessibility:** each group is an ordered list labelled with its name, test count and state, and stations carry hidden text ("Test 12: đang chạy"). The judging panel is a polite live region.
- **Sizes:** in the problem-page result panel, branches are 48px tall with a 34px spur and stations at 26px pitch. On the submission map they are 60px, 40px and a fluid 40–72px pitch, with station tags shown. On phone the pitch is 18px.

### Per-Test Strip (signature, submission page)
A per-test table that rides a vertical rail.
- **Group header:** 44px on `bg-sunk`. An `ink` interchange ring sits in the rail column, then the signage group name with the test count in UI text, and the group score on the right (green when accepted).
- **Row:** 38px, 13px text. Columns: rail, test number, signage verdict code plus text label, time with a 64px time bar measured against the limit, and memory. The rail is a 4px vertical line in the row's ink with a station on it, using the same station states as the network, turned vertical.
- **States:** TLE turns the rail, the code, the time and the bar amber. WA turns the rail and the code scarlet. Running uses a cobalt dashed rail and `cobalt-ink` text. A run of skipped tests collapses into one dashed-rail note that says why they were skipped ("Test 12–20 được bỏ qua vì subtask đã dừng ở test 11."). Waiting rows have a 2px `rule-2` rail.
- **Sample diff:** when a public sample fails, a diff block opens under its row. The rail continues in faded scarlet. A tab set sits above a three-column grid (Input, Expected, Your output) in mono, with `green-soft` insertions and `scarlet-soft` deletions.

### Contest Line
The contest's problems drawn as stations A–E in a 48px strip.
- **Stops:** 26px circles with a 2.5px ring, joined by 26px by 3px track, each lettered in signage 700 at 13px. Not yet submitted: `ink-4` ring and `ink-3` letter. Solved: filled green with a `bg` letter, and the track after it turns green. Tried: scarlet ring and letter, plus a scarlet count badge (wrong attempts) at the top right, so tried never relies on colour. Each stop link carries an `aria-label` with its status. Current problem: cobalt ring with a 4px `cobalt-soft` halo.
- **Countdown:** right-aligned, signage 600 at 20px.

### Scoreboard (contest)
This is a real `<table>` inside a 12px panel card that scrolls horizontally when narrow.
- **Header:** the problem columns carry the contest line. Each column has a 28px station (an ink ring with its letter in signage 700), and a 3px `rule-2` track runs through them from A to the last problem. Under each letter sits a count in 12px `ink-3`: solved / tried for ICPC, full score / submitted for IOI. The other headers use signage at 12px, tracked .08em, in `ink-3`.
- **Rows:** 56px tall, with a hairline between them. Rank is in signage 600 at 18px. Each name has a 28px initial disc. The total is in signage 600 at 20px. Penalty is in `ink-3`. Ties share a rank.
- **Own row:** the row is tinted with `color-mix(cobalt 8%, panel)`, the rank is in `cobalt-ink` and the initial disc is filled cobalt. A "BẠN" signage tag in `cobalt-ink` on `cobalt-soft` makes sure the row is never marked by colour alone.
- **ICPC cell:** a 60×40px chip with an 8px radius. The glyph carries the verdict, and the colour only repeats it. `+` or `+n` with the solve time (h:mm) means solved after n wrong attempts, on `green-soft`. The same chip filled solid `green` with `bg` text means first to solve. `−n` means not solved yet, on `scarlet-soft`. `?` with "đang chấm" means judging, on `cobalt-soft` with a 1.5px dashed cobalt border. An empty cell means not submitted. Every chip carries screen-reader text.
- **IOI cell:** the points in signage 600 at 18px, over a 3px track filled to the score. A full 100 is drawn in `green`; a partial score has an `ink` number with an `ink-3` fill; 0 is in `ink-3`. An empty cell means not submitted.
- **Footer:** a hairline row that sums up who is not listed and links "Hiện tất cả".
- **Empty:** a centred message, "Chưa có ai nộp bài", with a primary button into problem A.
- **Contest strip on this page:** a judging problem gets a dashed cobalt ring. In IOI, the badge on a tried stop shows its points, not a count of wrong attempts.

## Do's and Don'ts

### Do:
- **Do** keep green, amber, scarlet and cobalt for AC, TLE/MLE, WA/RE/CE and the user's own action or current station. The only exceptions are the wordmark's ring stubs and the separate code-syntax family.
- **Do** pair every verdict colour with a signage code or text label, and make failing stations larger, filled and haloed.
- **Do** use `amber-ink` and `cobalt-ink` for text, and keep `amber` and `cobalt` for strokes and fills.
- **Do** draw every station in waiting ink at rest, and dash the rest of a subtask after its first failure.
- **Do** separate surfaces with 1px `rule` hairlines and the sunk / ground / panel / raise tonal steps.
- **Do** set signage (Barlow Semi Condensed) uppercase, tracked and short: codes, labels, scores, the wordmark.
- **Do** turn off `calt` and `liga` everywhere code or test I/O is shown.
- **Do** ship both themes from the same tokens, follow the system preference by default, and drop every animation when reduced motion is on.

### Don't:
- **Don't** use a line ink as decoration, a brand tint or a card fill. The soft washes exist only for verdict chips, diff marks, the error-line band, selection and the current-stop halo.
- **Don't** show a verdict by colour alone.
- **Don't** add drop shadows to cards, panels or buttons. Zero-offset halos belong to stations only.
- **Don't** set sentences or body copy in the signage face, and don't use JetBrains Mono outside code, I/O and key hints.
- **Don't** put `amber` text on the porcelain ground. It fails contrast; use `amber-ink`.
- **Don't** show per-test results as a bare table. They always ride a line: the network, or the strip's rail.
