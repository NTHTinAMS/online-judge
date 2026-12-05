# Chấm Online Judge Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A class-sized online judge ("Chấm"): problems, in-page submit with live per-test results, Docker-sandboxed judging of C++/Python, ICPC/IOI contests with scoreboards, a minimal admin page.

**Architecture:** One Node process: `node:http` server rendering HTML with an auto-escaping tagged template, `node:sqlite` storage, and an in-process worker that judges one submission at a time by running `docker run` on a judge image whose `runner.py` streams one JSON line per test. The browser polls a server-rendered HTML fragment, so the test network is rendered by a single server function.

**Tech Stack:** Node 26 plain JS (ESM), no npm dependencies; `node:test`; Docker (Debian bookworm-slim + g++ + python3 + testlib.h); vendored KaTeX (server-side render) and 4 @fontsource woff2 font families.

**Spec:** `design/brief.md` (incl. "Build spec (For Claude)"), `design/HANDOFF.md`, `PRODUCT.md`, `DESIGN.md`, `design/mockup/*.html` + `styles.css`.

## Global Constraints

- No runtime npm dependencies, no build step. `package.json`: `"type": "module"`, scripts `start` = `node server.js`, `test` = `node --test`, `judge-image` = `docker build -t cham-judge judge`.
- UI copy is Vietnamese only. Verdict codes: AC, WA, TLE, MLE, RE, CE, IE; skipped = SK (UI: "bỏ qua").
- Languages: `cpp17`, `cpp20`, `py3` (labels "C++17", "C++20", "Python 3"). Compile: `g++ -O2 -pipe -std=c++17|c++20`, 10 s limit; Python: `python3 -m py_compile` (SyntaxError → CE).
- Source ≤ 64 KB. Output > 64 MB → WA. At most 1 `queued`/`judging` non-rejudge submission per user.
- Queue order `ORDER BY rejudge ASC, id ASC`. One submission judged at a time.
- Every HTML interpolation goes through `html` from `src/html.js` (auto-escape). `raw()` only for trusted, already-escaped HTML.
- POST requests with an `Origin` header not matching `Host` → 403. Session cookie `sid`: HttpOnly, SameSite=Lax, Path=/, 30 days.
- Usernames `^[a-z0-9_]{3,20}$` (lower-cased on input); full name 1–60 chars; password ≥ 6 chars.
- Times stored as integer ms since epoch. Displayed in Asia/Ho_Chi_Minh.
- UI tasks: match `design/mockup/*` (layout, type, colour, states); reuse `styles.css` tokens. The mockup radio `mockbar` and `.st`/`body:has(#s-…)` switching must not ship. Light/dark follow system; a top-bar toggle overrides via `html[data-theme]` + localStorage. Reduced motion disables all animation.
- Never show hidden-test input/output; never show another user's code; hide others' contest submissions until the contest ends.

## Review Focus

1. A student program reading hidden test files (`/secret/...`) or the checker → must fail (WA/RE), never AC. Test in Task 3.
2. A teacher's zip made on macOS/Windows (single root folder, `__MACOSX/`, `.DS_Store`, `Thumbs.db`, `..` paths, huge entries) → parse correctly or reject with a Vietnamese message. Tests in Task 2.
3. A rejudge mid-contest must neither block students' new submissions nor run before them. Tests in Task 4.
4. Contest time boundaries: problem invisible before start to non-setters, submissions at/after `end_at` are practice (no contest tag), others' contest submissions hidden until `end_at`. Tests in Task 5.
5. HTML/script injection through full name, problem title, statement, source code, compile log, sample output. Tests in Tasks 1, 2 and 8.

---

### Task 1: Core server (DB, HTTP, auth, layout shell)

**Files:**
- Create: `package.json`, `server.js`, `cli.js`, `src/db.js`, `src/html.js`, `src/router.js`, `src/auth.js`, `test/helpers.js`, `test/core.test.js`
- Modify: `.gitignore` (add `data/`, `node_modules/`)

**Interfaces:**
- Produces:
  - `openDb(file: string) -> DatabaseSync` (`src/db.js`): runs schema below with `CREATE TABLE IF NOT EXISTS`, `PRAGMA journal_mode=WAL`, `foreign_keys=ON`.
  - `html` tagged template → `SafeHtml` (`{toString()}`); arrays are joined; `null/undefined/false` render as ''; `raw(s) -> SafeHtml`; `esc(s) -> string` (`src/html.js`).
  - `Router` (`src/router.js`): `get(pattern, fn)`, `post(pattern, fn)`, `async handle(req, res, ctxBase)`. Patterns like `/problems/:code`. Handler gets `ctx = {req, res, params, query: URLSearchParams, user, db, dataDir, now: Date.now()}` and returns nothing (writes response). Helpers exported: `send(res, status, body, type='text/html; charset=utf-8')`, `json(res, obj, status=200)`, `redirect(res, url)`, `readBody(req, limitBytes) -> Promise<Buffer>` (413 error object when over), `parseForm(buf) -> Record<string,string>`, `serveStatic(res, rootDir, urlPath)` (no `..`, sets content types for css/js/woff2/png/jpg/svg/gif/webp, `Cache-Control: public, max-age=86400`). Unknown route → 404 page.
  - `src/auth.js`: `hashPassword(pw) -> string` (`scrypt$<salt hex>$<hash hex>`), `verifyPassword(pw, stored) -> boolean` (timingSafeEqual), `createSession(db, userId) -> token`, `userFromRequest(db, req) -> user|null`, `destroySession(db, token)`, `register(db, {username, name, password}) -> {user}|{error: string}` (Vietnamese error), `login(db, username, password) -> user|null`.
  - `layout({title, user, nav, body, contestStrip?, scripts?}) -> SafeHtml` in `src/views/layout.js` (created here as a minimal shell, finished in Task 6).
  - `createServer({db, dataDir}) -> http.Server` exported from `server.js`; `server.js` run directly listens on `PORT` (default 3000), DB at `data/cham.db`, and starts the judge worker (Task 4 wires it).
  - `cli.js setter <username>` sets `users.setter = 1`, prints a Vietnamese confirmation or error.
  - `test/helpers.js`: `startTestServer() -> {url, db, dataDir, close(), signup(username, {setter}) -> cookie string}` using a temp dir and port 0.
- Schema (exact):

```sql
users(id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, name TEXT NOT NULL, pass TEXT NOT NULL, setter INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL);
problems(id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, title TEXT NOT NULL, legend TEXT NOT NULL DEFAULT '', input TEXT NOT NULL DEFAULT '', output TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', time_ms INTEGER NOT NULL DEFAULT 1000, memory_mb INTEGER NOT NULL DEFAULT 256, public INTEGER NOT NULL DEFAULT 0, groups TEXT NOT NULL DEFAULT '[]', has_checker INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
contests(id INTEGER PRIMARY KEY, name TEXT NOT NULL, format TEXT NOT NULL CHECK(format IN ('icpc','ioi')), start_at INTEGER NOT NULL, end_at INTEGER NOT NULL, invite_code TEXT, created_at INTEGER NOT NULL);
contest_problems(contest_id INTEGER NOT NULL REFERENCES contests(id), problem_id INTEGER NOT NULL REFERENCES problems(id), position INTEGER NOT NULL, PRIMARY KEY(contest_id, problem_id));
participants(contest_id INTEGER NOT NULL REFERENCES contests(id), user_id INTEGER NOT NULL REFERENCES users(id), joined_at INTEGER NOT NULL, PRIMARY KEY(contest_id, user_id));
submissions(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), problem_id INTEGER NOT NULL REFERENCES problems(id), contest_id INTEGER REFERENCES contests(id), lang TEXT NOT NULL, source TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued', verdict TEXT, score INTEGER, time_ms INTEGER, memory_kb INTEGER, results TEXT NOT NULL DEFAULT '[]', compile_log TEXT, rejudge INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sub_queue ON submissions(status, rejudge, id);
CREATE INDEX IF NOT EXISTS sub_user ON submissions(user_id, problem_id);
```

`problems.groups` JSON: `[{dir: "sample", label: "Ví dụ", points: 0, note: "", tests: 2, sample: true}, {dir: "sub1", label: "Subtask 1", points: 40, note: "n ≤ 10^3", tests: 6, sample: false}]`.
`submissions.results` JSON: `[{g: 0, t: 1, v: "AC", time_ms: 3, mem_kb: 3400, note?: "", out?: "<user output, sample tests only, ≤ 64 KB>"}]`.

- [ ] **Step 1: Write failing tests** in `test/core.test.js`:
  - `html escapes interpolations`: ``String(html`<p>${'<script>&"'}</p>`)`` === `'<p>&lt;script&gt;&amp;&quot;</p>'`; `raw('<b>')` passes through; nested `html` is not double-escaped; arrays join.
  - `password hash round-trip`: `verifyPassword('secret1', hashPassword('secret1'))` true, wrong password false, two hashes of the same password differ.
  - `register validates`: username `'AB'` → error; `'Minh_Anh'` stored as `'minh_anh'`; duplicate → error `'Tên đăng nhập đã có người dùng'`; password `'12345'` → error.
  - `session cookie flow` (via `startTestServer`): POST `/register` form → 303 with `Set-Cookie: sid=…; HttpOnly; SameSite=Lax`; GET `/` with cookie → 302 to `/problems`; POST `/logout` clears session.
  - `cross-origin POST rejected`: POST `/login` with `Origin: http://evil.test` → 403.
  - `static files`: GET `/public/../server.js` → 404.
  - `cli setter`: run `node cli.js setter <u>` with `CHAM_DB` env pointing at the test DB → user has `setter = 1`.
- [ ] **Step 2: Run** `node --test test/core.test.js` → FAIL (modules missing).
- [ ] **Step 3: Implement** the files above. `server.js` registers route modules by importing `src/routes/*.js` files that export `register(router)` (this task creates `src/routes/auth.js` with GET/POST `/login`, `/register`, POST `/logout`, and GET `/` → `/problems`). Login/register pages may be bare forms here; Task 6 styles them. DB path from `CHAM_DB` env or `data/cham.db`; data dir from `CHAM_DATA` or `data/`.
- [ ] **Step 4: Run** `node --test test/core.test.js` → PASS.
- [ ] **Step 5: Commit** `feat: core server, db schema, auth`.

### Task 2: Pure content logic (zip, test data, markdown + KaTeX, highlight, diff)

**Files:**
- Create: `src/zip.js`, `src/testdata.js`, `src/markdown.js`, `src/highlight.js`, `src/diff.js`, `public/vendor/katex/` (vendored), `test/content.test.js`, `test/fixtures/` (zips built in-test is fine)

**Interfaces:**
- Produces:
  - `readZip(buf: Buffer) -> [{name: string, data: Buffer}]` (stored + deflate via `zlib.inflateRawSync`; uses the central directory; throws `Error('File zip không hợp lệ')` on bad input; directories omitted).
  - `parseTestZip(entries) -> {groups: [{dir, label, points: 0, note: '', tests: n, sample}], files: [{path: 'sub1/1.in', data}], checker: Buffer|null} | {error: string}` — strips one common root folder; ignores `__MACOSX/`, names starting with `.`, `Thumbs.db`; rejects absolute or `..` paths; rejects total uncompressed > 256 MB; each top-level folder is a group ordered by name with `sample*` folders first; tests are `N.in`/`N.out` pairs ordered numerically (missing pair → error naming the file); `checker.cpp` at root → `checker`. Labels: sample → "Ví dụ", else "Subtask k" (k = 1-based among non-sample groups). Error copy Vietnamese.
  - `renderMarkdown(src: string) -> SafeHtml`: paragraphs (blank-line separated), `**b**`, `*i*`, `` `code` ``, `-`/`1.` lists, `![alt](url)` (only relative `/files/...` or `http(s)` URLs), `$…$` inline and `$$…$$` display math rendered with `katex.renderToString(tex, {throwOnError: false, displayMode})` imported from `public/vendor/katex/katex.mjs`. Math is extracted before escaping/inline formatting; everything else is escaped.
  - `highlight(source: string, lang: 'cpp17'|'cpp20'|'py3') -> SafeHtml`: lines wrapped `<span class="l">…</span>`; tokens wrapped in `kw`, `ty`, `str`, `num`, `cm` classes (the mockup's classes); everything escaped.
  - `firstDiffLine(expected: string, actual: string) -> number` (1-based, -1 when equal ignoring trailing whitespace per line and trailing blank lines).
- Vendor: `npm pack katex@latest` into a temp dir, copy `dist/katex.mjs`, `dist/katex.min.css`, `dist/fonts/*.woff2` into `public/vendor/katex/`; delete the temp dir. Keep the KaTeX LICENSE file.

- [ ] **Step 1: Write failing tests** in `test/content.test.js` (build zips in-test with a small `makeZip(files)` helper using `zlib.deflateRawSync` and the local-header/central-directory layout):
  - `readZip reads stored and deflated entries`.
  - `parseTestZip groups`: entries `CAPDOI/sample/1.in,1.out,2.in,2.out`, `CAPDOI/sub2/…`, `CAPDOI/sub1/10.in,10.out,2.in,2.out`, `__MACOSX/x`, `CAPDOI/.DS_Store` → groups `['sample','sub1','sub2']`, labels `['Ví dụ','Subtask 1','Subtask 2']`, sub1 test order `[2, 10]`.
  - `parseTestZip rejects`: `../evil/1.in` → error; `sub1/1.in` without `1.out` → error mentioning `sub1/1.in`; no groups → error.
  - `parseTestZip finds checker.cpp at root`.
  - `markdown escapes HTML`: `renderMarkdown('<img src=x onerror=1>')` contains `&lt;img` and no `<img`.
  - `markdown keeps math intact`: `renderMarkdown('$a_i * b_j$ and *x*')` contains `class="katex"`, contains `<em>x</em>`, and the KaTeX output encodes `a_i` as a subscript (contains `msub`).
  - `markdown rejects javascript: image URLs`.
  - `highlight escapes and marks keywords`: `highlight('int main(){ // <x>\n}', 'cpp17')` contains `<span class="ty">int</span>` and `&lt;x&gt;` inside a `cm` span.
  - `firstDiffLine`: `('1\n2\n3\n','1\n5\n3')` → 2; `('a  \n\n','a')` → -1.
- [ ] **Step 2: Run** `node --test test/content.test.js` → FAIL.
- [ ] **Step 3: Vendor KaTeX and implement** the five modules.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: zip/test-data parsing, markdown+katex, highlight, diff`.

### Task 3: Judge image and runner (Docker)

**Files:**
- Create: `judge/Dockerfile`, `judge/runner.py`, `judge/testlib.h` (downloaded from `https://raw.githubusercontent.com/MikeMirzayanov/testlib/master/testlib.h`), `test/runner.test.js`

**Interfaces:**
- Image `cham-judge`: `FROM debian:bookworm-slim`; apt `g++ python3`; `testlib.h` → `/usr/local/include/testlib.h`; `RUN mkdir -m 700 /secret`; `COPY runner.py /runner.py`; `ENTRYPOINT ["python3", "/runner.py"]`.
- Container contract (Task 4 builds this exact command): `docker run --rm --network none --cpus 1 --memory <memory_mb+256>m --memory-swap <same> --pids-limit 64 --read-only --tmpfs /work:rw,exec,size=320m --tmpfs /tmp:rw,size=64m --cap-drop ALL --cap-add SETUID --cap-add SETGID --cap-add CHOWN --cap-add KILL --cap-add DAC_OVERRIDE --security-opt no-new-privileges -v <problemDir>/tests:/secret/tests:ro -v <jobDir>:/secret/job:ro [-v <problemDir>/checker:/secret/checker:ro] cham-judge` (Windows host paths are fine).
- `/secret/job/job.json`: `{lang, time_ms, memory_mb, groups: [{dir, tests, sample}], checker: bool}`; `/secret/job/source` holds the code.
- Runner stdout protocol, one JSON object per line, flushed:
  - `{"compile":"ok"}` or `{"compile":"error","log":"<≤16 KB>"}` (then exit).
  - per test: `{"g":0,"t":1,"v":"AC|WA|TLE|MLE|RE|SK|IE","time_ms":n,"mem_kb":n,"note":"…","out":"…"}` — `out` only for sample groups when `v != "AC"` (≤ 64 KB); `note` from the checker's stderr first line (≤ 200 chars).
  - `{"done":true}` last.
- Runner rules:
  - Compile and run as uid/gid 65534 in `/work/box` (created by root, chowned), `TMPDIR=/tmp`, via `preexec_fn` (`setgroups([])`, `setgid`, `setuid`), plus `RLIMIT_FSIZE` = 64 MiB and `RLIMIT_STACK` = `memory_mb` MiB. Stdin = the test `.in` opened by root; stdout → `/work/box/out` (truncate per test); stderr discarded.
  - Measure with `os.wait4`: time = `ru_utime + ru_stime`, memory = `ru_maxrss` KB. Wall kill at `3 × time_ms + 1000` ms.
  - Verdict order: CPU time > limit or wall kill → TLE; maxrss > `memory_mb × 1024` or SIGKILL without timeout (OOM) → MLE; SIGXFSZ → WA (output too large); nonzero exit/other signal → RE; else compare.
  - Compare: with checker → `/secret/checker <in> /work/box/out <ans>` as root, 10 s limit; exit 0 → AC, 1 or 2 → WA, 7 → WA, anything else → IE. Without checker → token-by-token equality (`split()` on whitespace).
  - After each test kill every uid-65534 process (fork a helper that drops to 65534 and calls `os.kill(-1, SIGKILL)`).
  - Within a group, after the first non-AC test, emit the remaining tests as `SK` without running them.
  - Checker compile mode: when `job.json` has `"compile_checker": true`, compile `/secret/job/source` with `g++ -O2 -std=c++17` to `/work/box/checker`, then write its bytes to stdout as base64 inside `{"checker":"<b64>"}` or `{"compile":"error","log":…}`.

- [ ] **Step 1: Write failing tests** in `test/runner.test.js`. At the top, `const skip = spawnSync('docker', ['info']).status !== 0 && 'docker not running'`, and every test uses `{skip}`. A helper `runJob({lang, source, groups: {sample: [['1 2\n','3\n']], sub1: [...]}, time_ms=1000, memory_mb=256, checker?}) -> lines[]` writes a temp problem dir + job dir and spawns the Task 3 command. Tests:
  - `cpp AC`: a+b solution → all `AC`, last line `{"done":true}`.
  - `py3 AC` and `py3 syntax error → CE`.
  - `cpp compile error → CE with log`.
  - `WA on sample includes out`: wrong answer → sample test `v: 'WA'` with `out` set; later tests in that group `SK`.
  - `TLE`: `while(1);` with `time_ms: 500` → `TLE`, rest of the group `SK`.
  - `MLE`: allocate and touch 300 MB with `memory_mb: 64` → `MLE`.
  - `RE`: `int *p=0; *p=1;` → `RE`.
  - `reading hidden tests fails`: program prints the contents of `/secret/tests/sub1/1.out` (fopen) → not `AC`.
  - `fork leftovers are killed`: program forks a child that sleeps 60 s then exits 0 with correct output → `AC`, and the job finishes in < 20 s.
  - `testlib checker`: a testlib checker accepting any answer equal ±1 → `AC` for off-by-one output.
- [ ] **Step 2: Run** `npm run judge-image` then `node --test test/runner.test.js` → FAIL (runner missing / wrong output).
- [ ] **Step 3: Implement** `judge/Dockerfile`, `judge/runner.py`; download `testlib.h`.
- [ ] **Step 4: Run** `npm run judge-image && node --test test/runner.test.js` → PASS (none skipped).
- [ ] **Step 5: Commit** `feat: docker judge image and runner`.

### Task 4: Judge service, scoring of a submission, queue

**Files:**
- Create: `src/judge.js`, `src/scoring.js`, `test/judge.test.js`
- Modify: `server.js` (start worker, requeue stuck)

**Interfaces:**
- Consumes: Task 3 container contract; Task 1 schema.
- Produces:
  - `scoreSubmission(groups, results) -> {score, verdict, time_ms, memory_kb}` (`src/scoring.js`): score = Σ points of groups whose every test is AC; verdict = first non-AC, non-SK verdict in judge order, else `AC`; time/memory = max over run tests.
  - `nextQueued(db) -> submission|null` (`ORDER BY rejudge, id`), `requeueStuck(db)` (`judging` → `queued`), `enqueueRejudge(db, problemId)` (sets all done submissions of the problem to `queued`, `rejudge=1`, clears results), `hasPending(db, userId) -> boolean` (ignores `rejudge = 1`).
  - `judgeSubmission(db, sub, problem, {dataDir, spawnRunner})`: writes job dir under `os.tmpdir()`, sets `status='judging'`, consumes runner lines; after every test line updates `results` (JSON) in the DB; on compile error sets `verdict='CE'`, `score=0`, `compile_log`; at `done` sets `status='done'` plus `scoreSubmission` fields; any spawn/parse failure or missing `done` → `verdict='IE'`, `status='done'`. Always deletes the job dir.
  - `spawnRunner(args: {problemDir, jobDir, memory_mb, hasChecker}) -> AsyncIterable<object>` default implementation runs the Task 3 `docker run` and yields parsed lines; tests inject a fake.
  - `compileChecker(source: Buffer, {spawnRunner}) -> {ok: true, binary: Buffer}|{ok: false, log}`.
  - `startWorker(db, {dataDir, spawnRunner}) -> {stop()}`: loop `nextQueued` → `judgeSubmission`, idle poll 500 ms.
  - Problem files layout: `<dataDir>/problems/<id>/tests/<dir>/<n>.in|.out`, `<dataDir>/problems/<id>/checker`, `<dataDir>/problems/<id>/files/<name>` (images).
- [ ] **Step 1: Write failing tests** in `test/judge.test.js` (fake `spawnRunner` yields scripted lines; DB via `openDb(':memory:')`):
  - `scoreSubmission`: groups sample(0), sub1(40), sub2(60); results sub1 all AC, sub2 TLE at test 2 → `{score: 40, verdict: 'TLE'}`; all AC → `{score: 100, verdict: 'AC'}`; sample WA + subs AC → `{score: 100, verdict: 'WA'}`.
  - `judgeSubmission streams results`: after the fake yields 2 test lines (pause via a promise), DB `results` has 2 entries and `status='judging'`; at end `status='done'`.
  - `compile error` → `verdict 'CE'`, `compile_log` set, `score 0`.
  - `runner crash → IE`: fake throws → `verdict 'IE'`, `status 'done'`.
  - `queue order`: rejudge rows id 1–3, new row id 4 → `nextQueued` returns 4.
  - `hasPending ignores rejudge rows`.
  - `requeueStuck` moves `judging` → `queued`.
  - Docker-gated (same skip rule as Task 3): `end-to-end AC through docker` with the default `spawnRunner`.
- [ ] **Step 2: Run** `node --test test/judge.test.js` → FAIL.
- [ ] **Step 3: Implement**; wire `requeueStuck` + `startWorker` in `server.js` (not when imported by tests).
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: judge service and queue`.

### Task 5: Access rules and boards

**Files:**
- Create: `src/access.js`, `test/access.test.js`
- Modify: `src/scoring.js` (add boards), `test/judge.test.js` → no; boards tested in `test/access.test.js`

**Interfaces:**
- Produces (`src/access.js`, all take `now`):
  - `contestState(contest, now) -> 'upcoming'|'running'|'ended'` (`running` when `start_at <= now < end_at`).
  - `canViewProblem(db, user, problem, now) -> boolean`: setter, or `public`, or the problem is in a contest the user joined with `start_at <= now`.
  - `submitContestId(db, user, problem, now) -> number|null`: a running contest containing the problem that the user joined.
  - `canSeeSubmission(db, viewer, sub, now) -> boolean`: own → yes; setter → yes; problem not viewable by viewer → no; `sub.contest_id` and that contest not ended → no; else yes.
  - `canSeeCode(viewer, sub) -> boolean`: only the author.
  - `joinContest(db, user, contest, code, now) -> {ok}|{error}`: wrong invite code → `'Mã mời không đúng'`; ended → `'Contest đã kết thúc'`.
- Produces (`src/scoring.js`):
  - `contestBoard(db, contest, now) -> {problems: [{id, letter, code, title, stat: {a, b}}], rows: [{rank, user: {id, username, name}, total, penalty, cells: [cell|null]}]}` computed on every call from submissions with `contest_id = contest.id` of participants.
    - ICPC: per problem, submissions in id order up to the first full-score one; wrong attempts = earlier done submissions with verdict not in (`CE`,`IE`); `penalty += floor((solve_at - start_at)/60000) + 20 × wrong`; cell `{kind: 'solved'|'first'|'tried'|'judging', wrong, minutes}`; `judging` when unsolved and a queued/judging submission exists; `first` = earliest solve of that problem. Sort by solved desc, penalty asc; ties (same solved and penalty) share rank. `stat` = `{a: solvers, b: users who submitted}`.
    - IOI: cell `{kind: 'score', score, max}` best score per problem; total sum; sort by total desc; ties share rank. `stat` = `{a: full-score users, b: submitters}`.
    - Rows include every participant (participants with no submissions get empty cells, rank by the same rule).
  - `globalRanking(db) -> [{rank, user, solved}]`: solved = distinct problems with a submission whose `score` = the problem's total points (> 0); ties share rank; only users with solved ≥ 1.
- [ ] **Step 1: Write failing tests** in `test/access.test.js` with an in-memory DB and inserted rows:
  - `problem hidden before contest start`: non-public problem in contest starting at now+1h, joined user → `canViewProblem` false; at start → true; non-joined user → false; setter → true.
  - `submission at end_at is practice`: `submitContestId` at `end_at` → null; at `end_at-1` → contest id.
  - `others' contest submissions hidden until end`, own visible, visible after end.
  - `code visible only to author` (setter false).
  - `wrong invite code`.
  - `ICPC ranking`: user A solves P1 at 10 min after 1 WA and 1 CE → penalty 30; user B solves P1 at 30 min → penalty 30, same rank as A (shared rank 1); first-solve flag on A; a queued submission on P2 → `judging` cell.
  - `IOI ranking`: best of 40 and 70 → 70; totals and shared ranks.
  - `globalRanking counts full-score problems only`.
- [ ] **Step 2: Run** `node --test test/access.test.js` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: visibility rules, contest boards, global ranking`.

### Task 6: UI foundation (assets, CSS, layout, auth pages)

**Files:**
- Create: `public/css/app.css`, `public/js/app.js`, `public/fonts/*.woff2` + `public/css/fonts.css`, `src/views/components.js`
- Modify: `src/views/layout.js`, `src/routes/auth.js`, `test/core.test.js` (render assertions)

**Interfaces:**
- Consumes: `html`, Router, auth from Task 1.
- Produces:
  - `layout({title, user, active: 'problems'|'submissions'|'contests'|'ranking'|null, body, contestStrip?: SafeHtml, scripts?: string[], bodyClass?})` — top bar exactly as mockup (wordmark ring, nav "Bài tập / Bài nộp / Contest / Bảng xếp hạng" with `aria-current`, search form GET `/problems?q=` with `/` shortcut, avatar link to profile or "Đăng nhập"/"Đăng ký", "Quản trị" link for setters, theme toggle, phone menu button that toggles the nav), links `/public/css/fonts.css`, `/public/vendor/katex/katex.min.css`, `/public/css/app.css`, `/public/js/app.js` (theme + menu + `/` shortcut).
  - `src/views/components.js`: `verdictChip(sub)`, `verdictLabel(v) -> string` (Vietnamese: AC "Chấp nhận", WA "Sai kết quả", TLE "Quá thời gian", MLE "Quá bộ nhớ", RE "Lỗi khi chạy", CE "Lỗi biên dịch", IE "Lỗi hệ thống", SK "Bỏ qua", queued "Đang chờ", judging "Đang chấm"), `langLabel(lang)`, `timeAgo/formatTime(ms)`, `pager({page, pages, href})`, `emptyState(text, action?)`, `contestStrip({contest, problems, statuses, currentLetter, now})`, `initials(name)`.
  - `app.css`: `design/mockup/styles.css` minus mockup machinery; themes via `:root` light tokens, `@media (prefers-color-scheme: dark) { :root:not([data-theme=light]) {…} }`, `[data-theme=dark] {…}`; contest-strip workbench offset via a `body.in-contest` class; KaTeX math `.katex .mathnormal` uses STIX Two Text italic; plus generic page styles for lists, forms, tables built from DESIGN.md components (inputs 36px, 8px radius, 1px `rule-2` border, cobalt focus ring; data tables with hairline rows; no shadows).
  - Fonts: `npm pack @fontsource/be-vietnam-pro @fontsource/barlow-semi-condensed @fontsource/stix-two-text @fontsource/jetbrains-mono` in a temp dir; copy woff2 for the weights the mockup uses (Be Vietnam Pro 400/500/600; Barlow SC 500/600/700; STIX Two Text 400 italic; JetBrains Mono 400/500) for subsets `vietnamese`, `latin`, `latin-ext`; write `fonts.css` with `@font-face` + `unicode-range` + `font-display: swap`. Keep OFL license files.
  - Login/register pages: centred 380px panel, labelled fields, inline Vietnamese errors (`aria-describedby`), keep entered values on error, `?next=` redirect support.
- [ ] **Step 1: Write failing tests** (add to `test/core.test.js`): GET `/login` contains `<link rel="stylesheet" href="/public/css/app.css"`, `lang="vi"`, the nav with 4 items; a registered user's name `<b>x</b>` renders escaped in the top bar; GET `/public/css/fonts.css` → 200; GET `/public/vendor/katex/katex.min.css` → 200; `app.css` contains no `mockbar` and no `#s-`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** (UI task: see the UI block in the brief).
- [ ] **Step 4: Run** → PASS; start the server and screenshot `/login` light and dark at 1440 and 390 wide.
- [ ] **Step 5: Commit** `feat: layout, theme, fonts, auth pages`.

### Task 7: Admin page

**Files:**
- Create: `src/routes/admin.js`, `src/views/admin.js`, `public/js/admin.js`, `test/admin.test.js`

**Interfaces:**
- Consumes: `parseTestZip`, `compileChecker`, `enqueueRejudge`, `hashPassword`, `renderMarkdown`.
- Produces routes (setter only; others get 403 page):
  - GET `/admin` — three sections: Bài tập (list with code, title, public, tests count, links), Contest (list), Người dùng (search by username, reset password form).
  - GET/POST `/admin/problems/new`, GET/POST `/admin/problems/:code` — form: code (`^[A-Z0-9_]{2,20}$`, uppercase), title, legend, input, output, notes (textareas with a "Xem trước" preview of `renderMarkdown` via POST `/admin/preview`), time_ms (100–10000), memory_mb (16–1024), public checkbox, per-group points + note inputs (from `problems.groups`); total points shown.
  - POST `/admin/problems/:code/tests` — raw zip body (≤ 256 MB, `Content-Type: application/zip`) sent by `admin.js` with `fetch`; `parseTestZip`; on checker compile it with `compileChecker` (failure → 400 with the log, nothing replaced); replaces `<dataDir>/problems/<id>/tests` atomically (write to a temp dir then rename), keeps existing points for groups with the same `dir`, responds JSON `{groups}`.
  - POST `/admin/problems/:code/files?name=<file>` — raw image body (png/jpg/gif/webp/svg by extension, ≤ 5 MB, name `^[\w.-]+$`), saved to `files/`; responds `{url: "/files/<code>/<name>"}` and the page shows the markdown snippet to paste. GET `/files/:code/:name` serves it (only if the problem is viewable; `Content-Security-Policy: sandbox` header for svg).
  - POST `/admin/problems/:code/rejudge` → `enqueueRejudge`, redirect with a flash "Đã đưa N bài nộp vào hàng chấm lại".
  - GET/POST `/admin/contests/new`, `/admin/contests/:id` — name, format (ICPC/IOI radio), start (`datetime-local`, Asia/Ho_Chi_Minh), duration minutes, invite code (optional), ordered problem codes (one per line, validated to exist).
  - POST `/admin/users/:username/password` — sets a new password (≥ 6).
- [ ] **Step 1: Write failing tests** in `test/admin.test.js` (via `startTestServer`; checker compile uses an injected fake by setting `ctxBase.spawnRunner`, or a zip without checker):
  - non-setter GET `/admin` → 403.
  - create problem → row exists, code uppercased; invalid code → 400 with Vietnamese error, form keeps values.
  - upload test zip → files on disk under `problems/<id>/tests/sample/1.in`, `groups` JSON has labels; re-upload keeps points of `sub1`.
  - bad zip → 400 JSON `{error}` and old tests untouched.
  - rejudge → submissions of that problem `queued` with `rejudge=1`.
  - create contest with unknown problem code → 400 naming the code.
  - password reset → user can log in with the new password.
  - image upload name `../x.png` → 400.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** (UI task: no mockup; build from DESIGN.md components — forms, panels, tables; same top bar).
- [ ] **Step 4: Run** → PASS; screenshot the problem edit form light/dark.
- [ ] **Step 5: Commit** `feat: admin page`.

### Task 8: Problem list, problem page, submit, live result panel

**Files:**
- Create: `src/routes/problems.js`, `src/views/problem.js`, `src/views/network.js`, `public/js/problem.js`, `test/problem.test.js`

**Interfaces:**
- Consumes: `canViewProblem`, `submitContestId`, `hasPending`, `renderMarkdown`, `contestStrip`, `layout`.
- Produces:
  - `renderNetwork(groups, sub|null, {variant: 'panel'|'map'}) -> SafeHtml` (`src/views/network.js`): the mockup's `.network` markup (trunk, spurs, stops with states `wait|ac|tle|mle|wa|re|run|skip`, branch states `ok|live|fail`, tags, sr text, the last finished stop gets `landed`, the first unfinished stop while judging gets `run`; IE/CE leave stops `wait`). `resultPanel(problem, sub|null, user)` renders the whole `.journey` section with head (status, meta "test x / n · lần nộp #id", score) and foot ("Xem chi tiết" link to `/submissions/:id`).
  - GET `/problems` — list: code, title, points, solved count, the viewer's best score (accepted/partial/none marker with text), search `q` over code/title, only viewable problems, empty state.
  - GET `/problems/:code` — mockup `problem.html` layout: statement (title, limits incl. "Đã giải x / y", markdown sections, samples from `sample` group files, subtask list from `groups`), workbench (language select, file upload that loads into the textarea, textarea editor with line-number gutter, Tab → 4 spaces, Ctrl/Cmd+Enter submits, draft in `localStorage` key `cham:draft:<code>:<lang>`), action bar, result panel showing the viewer's latest submission on this problem. Logged out: read-only editor + "Đăng nhập để nộp" (`/login?next=`). Not viewable → 404.
  - GET `/contests/:id/:letter` — same page in contest state (contest strip, crumb "<contest> / Bài C", title prefix "C. "); 404 unless the contest is running/ended and the viewer can view it.
  - POST `/problems/:code/submit` — JSON `{lang, source, contest_id?}` → `{id}`; errors JSON `{error}` 400 (Vietnamese): not logged in (401), not viewable (404), bad lang, empty or > 64 KB source, pending submission exists ("Bài trước của bạn vẫn đang chấm"). Contest tag from `submitContestId`.
  - GET `/submissions/:id/panel` — `resultPanel` fragment (same visibility as the submission) with header `X-Status: queued|judging|done`. `problem.js` polls it every 700 ms after submit and on load while the latest submission is not done, replacing the panel; stops on done.
- [ ] **Step 1: Write failing tests** in `test/problem.test.js`:
  - `renderNetwork` with a TLE at sub2 test 2: that stop has class `tle` and sr text "Test 2: quá thời gian", following stops `skip`, branch `fail`; a judging sub marks the next stop `run`.
  - list hides non-public problems from students and shows them to setters.
  - problem page shows sample input from the zip files and "Subtask 1" with "40 điểm".
  - logged-out page contains "Đăng nhập để nộp" and no enabled textarea.
  - submit creates a queued row; second submit while pending → 400 "Bài trước của bạn vẫn đang chấm"; > 64 KB → 400.
  - submit inside a running joined contest tags `contest_id`.
  - title `<script>` renders escaped.
  - panel fragment for another user's running-contest submission → 404.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** (UI task; match `problem.html` normal / contest / logged-out / judging states; desktop and phone).
- [ ] **Step 4: Run** → PASS; with Docker running, submit the demo AC/TLE solutions in the browser pane and screenshot judging + finished panels light/dark, desktop/phone.
- [ ] **Step 5: Commit** `feat: problem list, problem page, live judging panel`.

### Task 9: Submission page, submissions list, ranking, profile

**Files:**
- Create: `src/routes/submissions.js`, `src/views/submission.js`, `src/routes/users.js`, `src/views/users.js`, `public/js/submission.js`, `test/submission.test.js`

**Interfaces:**
- Consumes: `renderNetwork` (variant `map`), `canSeeSubmission`, `canSeeCode`, `highlight`, `firstDiffLine`, `globalRanking`.
- Produces:
  - GET `/submissions/:id` — mockup `submission.html`: head (title "Bài nộp #id", problem link, user, lang, time; verdict chip; big score `x / total`; actions), network map, per-test strip with rail (group headers, rows: test no., verdict code + label, time + time bar vs limit, memory; skipped runs collapsed into one dashed note "Test a–b được bỏ qua vì subtask đã dừng ở test c."), sample diff under a failing sample row (Input / Expected / Your output; first differing line marked), source card (highlighted, only if `canSeeCode`; else a note "Mã nguồn chỉ hiển thị với người nộp"), compile-error card for CE. While not done, `submission.js` polls GET `/submissions/:id/body` (fragment of the main content, `X-Status` header) every 700 ms.
  - GET `/submissions?mine=1&page=n&problem=CODE` — table: #, time, user, problem, lang, verdict chip, score, time, memory; 50 per page; only rows passing `canSeeSubmission`; filter tabs "Của tôi / Tất cả".
  - GET `/ranking` — `globalRanking` table (rank, user, solved), viewer row highlighted like the scoreboard own row with a "BẠN" tag.
  - GET `/users/:username` — profile: name, username, solved problems list (links), counts. 404 for unknown.
- [ ] **Step 1: Write failing tests** in `test/submission.test.js`:
  - author sees source; another student sees verdict but not source text; source `</pre><script>` is escaped.
  - failing sample shows the user output and the expected output; a failing hidden test shows no input/output text.
  - skipped run collapses into "được bỏ qua".
  - CE page shows the escaped compile log.
  - list `mine=1` shows only own rows; another user's running-contest submission is absent from "Tất cả"; page 2 exists after 51 rows.
  - `/ranking` orders by solved; `/users/<u>` lists solved problem codes.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** (UI task; match `submission.html` judging / partial / wa / ce states).
- [ ] **Step 4: Run** → PASS; screenshots light/dark, desktop/phone.
- [ ] **Step 5: Commit** `feat: submission page, submissions list, ranking, profile`.

### Task 10: Contests (list, join, scoreboard, countdown)

**Files:**
- Create: `src/routes/contests.js`, `src/views/contest.js`, `public/js/contest.js`, `test/contest.test.js`

**Interfaces:**
- Consumes: `contestBoard`, `contestState`, `joinContest`, `contestStrip`.
- Produces:
  - GET `/contests` — sections "Đang diễn ra", "Sắp diễn ra", "Đã kết thúc"; each row: name, format, start, duration, participant count, state, join/enter action.
  - GET `/contests/:id` — overview: contest strip (problem stops once started and joined), facts, join form (invite code field only when the contest has one), problem list linking `/contests/:id/:letter` when allowed, link to the scoreboard.
  - POST `/contests/:id/join` — form `{code}` → redirect to the overview, or re-render with the error.
  - GET `/contests/:id/scoreboard` — mockup `scoreboard.html`: ICPC live (cells solved/first/tried/judging per DESIGN.md, viewer row tint + "BẠN"), IOI (score + track), empty state "Chưa có ai nộp bài" with a primary button to problem A; shows the viewer's rank; auto-refreshes every 15 s while running (reload the board fragment via `/contests/:id/scoreboard/body`).
  - `contest.js`: countdown in the strip (`data-end` ms; "Còn lại hh:mm:ss"; "Bắt đầu sau …" before start; "Đã kết thúc" after; reloads the page at 0).
- [ ] **Step 1: Write failing tests** in `test/contest.test.js`:
  - join without the right code → error "Mã mời không đúng"; with it → participant row.
  - contest problem page `/contests/:id/A` 404 before start, 200 for joined users while running.
  - ICPC scoreboard HTML: first solver cell carries the first-solve class and sr text; tie shows equal ranks; viewer row contains "BẠN".
  - IOI scoreboard shows best score per problem.
  - empty board shows "Chưa có ai nộp bài".
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** (UI task; match `scoreboard.html` ICPC live / IOI finished / empty; desktop and phone).
- [ ] **Step 4: Run** → PASS; screenshots light/dark, desktop/phone.
- [ ] **Step 5: Commit** `feat: contests, join, scoreboard`.

---

Finish (orchestrator, after Task 10): demo problem `demo/CAPDOI/` (statement text, `tests.zip` with `sample/`, `sub1/`, `sub2/`, solutions `ac.cpp`, `ac.py`, `tle.cpp`, `wa.cpp`, `ce.cpp`), a seeding script `node cli.js demo` that creates the problem from it, Vietnamese `TESTING.md` manual test guide, `README.md` run instructions.
