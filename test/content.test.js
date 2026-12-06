import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readZip } from '../src/zip.js';
import { parseTestZip } from '../src/testdata.js';
import { renderMarkdown } from '../src/markdown.js';
import { highlight } from '../src/highlight.js';
import { highlightHtml } from '../public/js/highlight.js';
import { firstDiffLine } from '../src/diff.js';
import { makeZip } from './helpers.js';
import { openDb } from '../src/db.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const entries = (names) => names.map((n) => ({ name: n, data: Buffer.from('x') }));

test('readZip reads stored and deflated entries', () => {
  const r = readZip(makeZip([['a.txt', 'hello', true], ['d/', ''], ['d/b.txt', 'world world world']]));
  // directory entries come through (empty) so parseTestZip can see empty group folders
  assert.deepEqual(r.map((e) => [e.name, e.data.toString()]), [['a.txt', 'hello'], ['d/', ''], ['d/b.txt', 'world world world']]);
  assert.throws(() => readZip(Buffer.from('not a zip')), /File zip không hợp lệ/);
});

test('parseTestZip groups', () => {
  const r = parseTestZip(entries(['CAPDOI/sample/1.in', 'CAPDOI/sample/1.out', 'CAPDOI/sample/2.in', 'CAPDOI/sample/2.out',
    'CAPDOI/sub2/1.in', 'CAPDOI/sub2/1.out', 'CAPDOI/sub1/10.in', 'CAPDOI/sub1/10.out', 'CAPDOI/sub1/2.in', 'CAPDOI/sub1/2.out',
    '__MACOSX/x', 'CAPDOI/.DS_Store']));
  assert.deepEqual(r.groups.map((g) => g.dir), ['sample', 'sub1', 'sub2']);
  assert.deepEqual(r.groups.map((g) => g.label), ['Ví dụ', 'Subtask 1', 'Subtask 2']);
  assert.deepEqual(r.groups.map((g) => g.tests), [2, 2, 1]);
  assert.deepEqual(r.files.filter((f) => f.path.startsWith('sub1/') && f.path.endsWith('.in')).map((f) => f.path), ['sub1/1.in', 'sub1/2.in']);
  assert.equal(r.checker, null);
});

test('parseTestZip renumbers tests 1..n in numeric order', () => {
  const zip = (names) => names.map((n) => ({ name: n, data: Buffer.from(n) }));
  const files = (r) => Object.fromEntries(r.files.map((f) => [f.path, f.data.toString()]));
  // gapped numbers keep their numeric order
  assert.deepEqual(files(parseTestZip(zip(['sub1/10.in', 'sub1/10.out', 'sub1/2.in', 'sub1/2.out']))),
    { 'sub1/1.in': 'sub1/2.in', 'sub1/1.out': 'sub1/2.out', 'sub1/2.in': 'sub1/10.in', 'sub1/2.out': 'sub1/10.out' });
  // 0-based numbering
  assert.deepEqual(Object.keys(files(parseTestZip(zip(['sample/0.in', 'sample/0.out', 'sample/1.in', 'sample/1.out'])))),
    ['sample/1.in', 'sample/1.out', 'sample/2.in', 'sample/2.out']);
  // a "./" prefix is not a hidden folder
  const dot = parseTestZip(zip(['./sample/1.in', './sample/1.out']));
  assert.deepEqual(dot.groups.map((g) => [g.dir, g.tests]), [['sample', 1]]);
  // Windows PowerShell 5.1 Compress-Archive writes "\" separators
  assert.deepEqual(Object.keys(files(parseTestZip(zip(['DE\\sub1\\3.in', 'DE\\sub1\\3.out', 'DE\\sub2\\1.in', 'DE\\sub2\\1.out'])))),
    ['sub1/1.in', 'sub1/1.out', 'sub2/1.in', 'sub2/1.out']);
});

test('parseTestZip rejects duplicate test numbers', () => {
  assert.match(parseTestZip(entries(['sub1/01.in', 'sub1/01.out', 'sub1/1.in', 'sub1/1.out'])).error, /sub1\/1\.in/);
});

test('parseTestZip rejects', () => {
  assert.ok(parseTestZip(entries(['../evil/1.in', '../evil/1.out'])).error);
  assert.match(parseTestZip(entries(['sub1/1.in'])).error, /sub1\/1\.in/);
  assert.ok(parseTestZip(entries(['readme.txt'])).error);
  assert.ok(parseTestZip([{ name: 'sub1/1.in', data: Buffer.alloc(0) }, { name: 'sub1/1.out', data: { length: 257 * 1024 * 1024 } }]).error);
});

test('parseTestZip finds checker.cpp at root', () => {
  const r = parseTestZip([...entries(['sub1/1.in', 'sub1/1.out']), { name: 'checker.cpp', data: Buffer.from('int main(){}') }]);
  assert.equal(r.checker.toString(), 'int main(){}');
  assert.equal(r.groups.length, 1);
});

test('parseTestZip labels by folder number', () => {
  const r = parseTestZip([...entries(['sub1/1.in', 'sub1/1.out', 'sub3/1.in', 'sub3/1.out']), { name: 'sub2/', data: Buffer.alloc(0) }, { name: 'README.txt', data: Buffer.from('x') }]);
  assert.deepEqual(r.groups.map((g) => g.label), ['Subtask 1', 'Subtask 3']);
  assert.deepEqual(r.warnings, ['Thư mục sub2 không có test nào nên bị bỏ qua']);
  // other spellings carry their number; unnumbered folders continue after the highest one
  const s = parseTestZip(entries(['subtask_2/1.in', 'subtask_2/1.out', 'Subtask 5/1.in', 'Subtask 5/1.out', 'big/1.in', 'big/1.out', 'sample/1.in', 'sample/1.out']));
  assert.deepEqual(s.groups.map((g) => [g.dir, g.label]), [['sample', 'Ví dụ'], ['big', 'Subtask 6'], ['Subtask 5', 'Subtask 5'], ['subtask_2', 'Subtask 2']]);
  assert.deepEqual(s.warnings, []);
  // a wrapping root folder's own directory entry is not a group
  const w = parseTestZip([{ name: 'DE/', data: Buffer.alloc(0) }, { name: 'DE/sub1/', data: Buffer.alloc(0) }, ...entries(['DE/sub1/1.in', 'DE/sub1/1.out'])]);
  assert.deepEqual([w.groups.map((g) => g.label), w.warnings], [['Subtask 1'], []]);
});

test('migration merges input/output/notes into legend', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cham-mig-'));
  try {
    const file = join(dir, 'cham.db');
    let db = openDb(file);
    db.prepare("INSERT INTO problems(code,title,legend,input,output,notes,created_at) VALUES('A','a','Đề.','n m','một số','Ghi chú.',0)").run();
    db.prepare("INSERT INTO problems(code,title,legend,input,created_at) VALUES('B','b','','x',0)").run();
    db.close();
    db = openDb(file);
    const a = db.prepare("SELECT legend,input,output,notes FROM problems WHERE code='A'").get();
    assert.deepEqual({ ...a }, { legend: 'Đề.\n\n## Dữ liệu vào\n\nn m\n\n## Kết quả\n\nmột số\n\nGhi chú.', input: '', output: '', notes: '' });
    assert.equal(db.prepare("SELECT legend FROM problems WHERE code='B'").get().legend, '## Dữ liệu vào\n\nx');
    db.close();
    db = openDb(file);
    assert.equal(db.prepare("SELECT legend FROM problems WHERE code='A'").get().legend, a.legend);
    db.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('markdown headings', () => {
  assert.ok(String(renderMarkdown('## Dữ liệu vào')).includes('<h2>Dữ liệu vào</h2>'));
  assert.ok(String(renderMarkdown('# A')).includes('<h2>A</h2>'));
  assert.ok(String(renderMarkdown('### B')).includes('<h3>B</h3>'));
  assert.ok(String(renderMarkdown('#### x')).includes('<h4>x</h4>'));
  // heading straight followed by text, CRLF from a real form post
  assert.equal(String(renderMarkdown('## Input\r\nDòng một\r\nDòng hai')), '<h2>Input</h2><p>Dòng một<br>Dòng hai</p>');
  assert.ok(String(renderMarkdown('#include <x>')).startsWith('<p>#include &lt;x&gt;'));
  assert.ok(String(renderMarkdown('a\n\n---\n\nb')).includes('<hr>'));
});

test('markdown fenced code keeps lines and escapes', () => {
  const h = String(renderMarkdown('```\n5 3 2\n<b>\n$x$\n```'));
  assert.ok(h.includes('<pre class="block">5 3 2\n&lt;b&gt;\n$x$</pre>'), h);
  assert.ok(!h.includes('katex') && !h.includes('<p>'));
  const t = String(renderMarkdown('Ví dụ:\n```text\n1  2\n\n**3**\n```\nHết $y$.'));
  assert.ok(t.includes('<pre class="block">1  2\n\n**3**</pre>') && t.includes('<p>Ví dụ:</p>') && t.includes('katex'), t);
});

test('markdown single newline becomes <br>', () => {
  assert.equal(String(renderMarkdown('5 3\n1 2 3')), '<p>5 3<br>1 2 3</p>');
});

test('markdown links allowed and blocked', () => {
  const h = String(renderMarkdown('[đề gốc](https://e.com/a?x=1&y=2) [ảnh](/files/A/a.png) [x](javascript:alert(1)) [y](//evil.com)'));
  assert.ok(h.includes('<a href="https://e.com/a?x=1&amp;y=2" rel="noopener">đề gốc</a>') && h.includes('<a href="/files/A/a.png" rel="noopener">ảnh</a>'), h);
  assert.ok(h.includes('[x](javascript:alert(1))') && h.includes('[y](//evil.com)') && (h.match(/<a /g) || []).length === 2);
  assert.ok(!String(renderMarkdown('[<b>](https://e.com/"onmouseover=1)')).includes('"onmouseover'));
  // stashed math/code must never be restored inside an attribute
  const m = String(renderMarkdown('[x](https://e.com/$a$) ![$b$](/files/A/a.png) [`c`](/files/`d`)'));
  assert.ok(!/(href|src|alt)="[^"]*</.test(m) && m.includes('katex'), m);
});

test('markdown escapes HTML', () => {
  const h = String(renderMarkdown('<img src=x onerror=1>'));
  assert.ok(h.includes('&lt;img') && !h.includes('<img'));
});

test('markdown keeps math intact', () => {
  const h = String(renderMarkdown('$a_i * b_j$ and *x*'));
  assert.ok(h.includes('class="katex"') && h.includes('<em>x</em>') && h.includes('msub'));
  assert.ok(String(renderMarkdown('$$x^2$$')).includes('katex-display'));
});

test('markdown lists and images', () => {
  const h = String(renderMarkdown('- a\n- **b**\n\n1. c\n\n![hi](/files/1/a.png) ![x](https://e.com/a.png)'));
  assert.ok(h.includes('<ul><li>a</li><li><strong>b</strong></li></ul>') && h.includes('<ol><li>c</li></ol>'));
  assert.ok(h.includes('<img alt="hi" src="/files/1/a.png">') && h.includes('src="https://e.com/a.png"'));
});

test('markdown rejects javascript: image URLs', () => {
  const h = String(renderMarkdown('![x](javascript:alert(1)) ![y](//evil.com/a.png)'));
  assert.ok(!h.includes('<img') && !h.includes('src='));
});

test('highlight escapes and marks keywords', () => {
  const h = String(highlight('int main(){ // <x>\n}', 'cpp17'));
  assert.ok(h.includes('<span class="ty">int</span>') && h.includes('<span class="cm">// &lt;x&gt;</span>'));
  assert.equal(h.match(/<span class="l">/g).length, 2);
  const p = String(highlight('for i in range(3): print("a<b") # c', 'py3'));
  assert.ok(p.includes('<span class="kw">for</span>') && p.includes('<span class="str">&quot;a&lt;b&quot;</span>') && p.includes('<span class="num">3</span>'));
});

test('highlight output is unchanged and comes from the tokenizer the browser editor shares', () => {
  const c = '#include <x>\nint a = 1; char s[] = "str\\"x" ; char c = \'c\'; // a & b\n\nauto p = &a; /* open\nmore';
  const cHtml = '<span class="l"><span class="kw">#include</span> <span class="str">&lt;x&gt;</span></span><span class="l"><span class="ty">int</span> a = <span class="num">1</span>; <span class="ty">char</span> s[] = <span class="str">&quot;str\\&quot;x&quot;</span> ; <span class="ty">char</span> c = <span class="str">&#39;c&#39;</span>; <span class="cm">// a &amp; b</span></span><span class="l"></span><span class="l"><span class="kw">auto</span> p = &amp;a; <span class="cm">/* open</span></span><span class="l"><span class="cm">more</span></span>';
  const p = "def f(x):\n    '''doc\n    s''' # x\n    return 'it''s' + 3\n";
  const pHtml = '<span class="l"><span class="kw">def</span> f(x):</span><span class="l">    <span class="str">&#39;&#39;&#39;doc</span></span><span class="l"><span class="str">    s&#39;&#39;&#39;</span> <span class="cm"># x</span></span><span class="l">    <span class="kw">return</span> <span class="str">&#39;it&#39;</span><span class="str">&#39;s&#39;</span> + <span class="num">3</span></span><span class="l"></span>';
  assert.equal(String(highlight(c, 'cpp17')), cHtml);
  assert.equal(String(highlight(p, 'py3')), pHtml);
  assert.equal(highlightHtml(c, 'cpp20'), cHtml);
  assert.equal(highlightHtml(p, 'py3'), pHtml);
  assert.ok(highlightHtml('def g(): # x', 'py3').startsWith('<span class="l"><span class="kw">def</span> g(): <span class="cm"># x</span>'));
});

test('firstDiffLine', () => {
  assert.equal(firstDiffLine('1\n2\n3\n', '1\n5\n3'), 2);
  assert.equal(firstDiffLine('a  \n\n', 'a'), -1);
  assert.equal(firstDiffLine('a', 'a\nb'), 2);
});

test('highlighter: unterminated string literals are linear, not quadratic', () => {
  for (const lang of ['cpp20', 'py3'])
    for (const q of ['"', "'"]) {
      const src = (q + '\\').repeat(32768);
      const t = performance.now();
      highlightHtml(src, lang);
      assert.ok(performance.now() - t < 200, `${lang} ${q}`);
    }
});

test('parseTestZip: tests at the zip root (or in one plain folder) form one per-test group', () => {
  const r = parseTestZip(entries(['sample/1.in', 'sample/1.out', '2.in', '2.out', '10.in', '10.out']));
  assert.deepEqual(r.groups.map((g) => [g.dir, g.label, g.tests, g.batch, g.points]), [['sample', 'Ví dụ', 1, undefined, 0], ['all', 'Các test', 2, false, 100]]);
  assert.deepEqual(r.files.map((f) => f.path).filter((p) => p.startsWith('all/')), ['all/1.in', 'all/1.out', 'all/2.in', 'all/2.out']);
  // one wrapping folder that is not a subtask/sample folder is unwrapped
  assert.deepEqual(parseTestZip(entries(['tests/1.in', 'tests/1.out', 'tests/2.in', 'tests/2.out'])).groups.map((g) => [g.dir, g.tests, g.batch]), [['all', 2, false]]);
  assert.deepEqual(parseTestZip(entries(['DE/sample/1.in', 'DE/sample/1.out', 'DE/1.in', 'DE/1.out'])).groups.map((g) => g.dir), ['sample', 'all']);
  // a lone subtask folder stays a batch subtask
  assert.deepEqual(parseTestZip(entries(['sub1/1.in', 'sub1/1.out'])).groups.map((g) => [g.label, g.batch]), [['Subtask 1', undefined]]);
  assert.match(parseTestZip(entries(['1.in', '1.out', 'sub1/1.in', 'sub1/1.out'])).error, /sub1/);
});

test('parseTestZip without sub folders scans the whole zip for test pairs', () => {
  const r = parseTestZip(entries(['DE/test10/x.inp', 'DE/test10/x.out', 'DE/test02/01.INP', 'DE/test02/01.OUT', 'DE/test01/01.inp', 'DE/test01/01.out', 'DE/readme.txt', 'DE/test01/']));
  assert.deepEqual(r.groups.map((g) => [g.dir, g.tests, g.batch]), [['all', 3, false]]);
  assert.deepEqual(r.warnings, []);
  // pairs keep their order by path: test01, test02, test10
  const ins = r.files.filter((f) => f.path.endsWith('.in'));
  assert.deepEqual(ins.map((f) => f.path), ['all/1.in', 'all/2.in', 'all/3.in']);
  // Themis style: one folder per test, files named after the problem
  const t = parseTestZip(entries(['Test01/CAPDOI.INP', 'Test01/CAPDOI.OUT', 'Test02/CAPDOI.INP', 'Test02/CAPDOI.OUT', 'sample/1.in', 'sample/1.out']));
  assert.deepEqual(t.groups.map((g) => [g.dir, g.tests]), [['sample', 1], ['all', 2]]);
  assert.match(parseTestZip(entries(['Test01/A.INP', 'Test02/A.OUT'])).error, /Test01\/A/);
});

test('parseTestZip accepts N.inp as the input file', () => {
  const r = parseTestZip(entries(['sub1/1.inp', 'sub1/1.out', 'sub1/2.in', 'sub1/2.out']));
  assert.deepEqual(r.files.map((f) => f.path), ['sub1/1.in', 'sub1/1.out', 'sub1/2.in', 'sub1/2.out']);
  assert.match(parseTestZip(entries(['sub1/1.inp', 'sub1/1.in', 'sub1/1.out'])).error, /Trùng/);
  assert.match(parseTestZip(entries(['sub1/1.out'])).error, /sub1\/1\.in/);
});
