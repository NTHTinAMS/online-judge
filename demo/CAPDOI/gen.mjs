// Sinh tests.zip cho bài CAPDOI (cố định seed): node demo/CAPDOI/gen.mjs
import zlib from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

let s = 20261205; // mulberry32
const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
const arr = (n, lo, hi) => Array.from({ length: n }, () => int(lo, hi));

function solve(k, a) { // sắp xếp + hai con trỏ
  const b = Float64Array.from(a).sort();
  let cnt = 0, j = b.length - 1;
  for (let i = 0; i < b.length; i++) { while (j >= 0 && b[i] + b[j] > k) j--; cnt += Math.max(0, j - i); }
  return cnt;
}
const T = (k, a) => [`${a.length} ${k}\n${a.join(' ')}\n`, `${solve(k, a)}\n`];

const G = 1e9;
const groups = {
  sample: [T(6, [1, 5, 2, 4, 3]), T(0, [-1, 1, 2])],
  sub1: [T(5, [3]), T(7, arr(10, 0, 9)), T(0, arr(1000, 0, 2)), T(2e9, arr(1000, 0, G)), T(G, arr(1000, 0, G)), T(10, Array(1000).fill(5))],
  sub2: [
    T(-3, [-2]), T(-2e9, [-G, G]), T(0, arr(1000, -G, G)), T(-5, arr(10000, -100, 100)), T(0, arr(50000, -G, G)),
    T(2e9, arr(200000, -G, G)), T(-2e9, arr(200000, -G, G)), T(0, arr(200000, -G, G)), T(G / 2, arr(200000, -G, G)),
    T(2e9, Array(200000).fill(G)), T(1999999999, Array(200000).fill(G)), T(-1, arr(200000, -50, 50)),
  ],
};

const files = Object.entries(groups).flatMap(([d, ts]) => ts.flatMap(([i, o], x) => [[`${d}/${x + 1}.in`, i], [`${d}/${x + 1}.out`, o]]));

function zip(files) {
  const locals = [], cds = []; let off = 0;
  for (const [name, content] of files) {
    const data = Buffer.from(content), n = Buffer.from(name), comp = zlib.deflateRawSync(data), crc = zlib.crc32(data);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(n.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, n, comp); cds.push(ch, n); off += 30 + n.length + comp.length;
  }
  const cd = Buffer.concat(cds), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}
const out = zip(files);
writeFileSync(fileURLToPath(new URL('tests.zip', import.meta.url)), out);
console.log(`tests.zip: ${files.length / 2} test, ${(out.length / 1e6).toFixed(2)} MB`);
