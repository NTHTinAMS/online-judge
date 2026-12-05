import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { readZip } from '../src/zip.js';
import { parseTestZip } from '../src/testdata.js';
import { renderMarkdown } from '../src/markdown.js';
import { highlight } from '../src/highlight.js';
import { firstDiffLine } from '../src/diff.js';

const crc32 = (b) => { let c, crc = ~0; for (const x of b) { c = (crc ^ x) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; crc = (crc >>> 8) ^ c; } return ~crc >>> 0; };
// files: [name, string|Buffer, stored?]; names ending in '/' are directories.
function makeZip(files) {
  const locals = [], cds = []; let off = 0;
  for (const [name, content, stored] of files) {
    const data = Buffer.from(content ?? ''), n = Buffer.from(name);
    const comp = stored ? data : zlib.deflateRawSync(data), method = stored ? 0 : 8;
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(crc32(data), 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(crc32(data), 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(n.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, n, comp); cds.push(ch, n); off += 30 + n.length + comp.length;
  }
  const cd = Buffer.concat(cds), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}
const entries = (names) => names.map((n) => ({ name: n, data: Buffer.from('x') }));

test('readZip reads stored and deflated entries', () => {
  const r = readZip(makeZip([['a.txt', 'hello', true], ['d/', ''], ['d/b.txt', 'world world world']]));
  assert.deepEqual(r.map((e) => [e.name, e.data.toString()]), [['a.txt', 'hello'], ['d/b.txt', 'world world world']]);
  assert.throws(() => readZip(Buffer.from('not a zip')), /File zip không hợp lệ/);
});

test('parseTestZip groups', () => {
  const r = parseTestZip(entries(['CAPDOI/sample/1.in', 'CAPDOI/sample/1.out', 'CAPDOI/sample/2.in', 'CAPDOI/sample/2.out',
    'CAPDOI/sub2/1.in', 'CAPDOI/sub2/1.out', 'CAPDOI/sub1/10.in', 'CAPDOI/sub1/10.out', 'CAPDOI/sub1/2.in', 'CAPDOI/sub1/2.out',
    '__MACOSX/x', 'CAPDOI/.DS_Store']));
  assert.deepEqual(r.groups.map((g) => g.dir), ['sample', 'sub1', 'sub2']);
  assert.deepEqual(r.groups.map((g) => g.label), ['Ví dụ', 'Subtask 1', 'Subtask 2']);
  assert.deepEqual(r.groups.map((g) => g.tests), [2, 2, 1]);
  assert.deepEqual(r.files.filter((f) => f.path.startsWith('sub1/') && f.path.endsWith('.in')).map((f) => f.path), ['sub1/2.in', 'sub1/10.in']);
  assert.equal(r.checker, null);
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

test('firstDiffLine', () => {
  assert.equal(firstDiffLine('1\n2\n3\n', '1\n5\n3'), 2);
  assert.equal(firstDiffLine('a  \n\n', 'a'), -1);
  assert.equal(firstDiffLine('a', 'a\nb'), 2);
});
