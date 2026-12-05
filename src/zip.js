import zlib from 'node:zlib';

const BAD = 'File zip không hợp lệ';
const MAX = 256 * 1024 * 1024;

// Reads via the central directory; no zip64, no encryption (-> "không hợp lệ").
export function readZip(buf) {
  try {
    let e = buf.length - 22;
    while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
    if (e < 0) throw 0;
    const n = buf.readUInt16LE(e + 10);
    let p = buf.readUInt32LE(e + 16), total = 0;
    const out = [];
    for (let i = 0; i < n; i++) {
      if (buf.readUInt32LE(p) !== 0x02014b50) throw 0;
      const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), size = buf.readUInt32LE(p + 24);
      const nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), lo = buf.readUInt32LE(p + 42);
      const name = buf.toString('utf8', p + 46, p + 46 + nl);
      p += 46 + nl + xl + cl;
      // directory entries are kept (empty) so an empty group folder can be reported
      if (name.endsWith('/')) { out.push({ name, data: Buffer.alloc(0) }); continue; }
      if ((total += size) > MAX) throw 0;
      if (buf.readUInt32LE(lo) !== 0x04034b50) throw 0;
      const start = lo + 30 + buf.readUInt16LE(lo + 26) + buf.readUInt16LE(lo + 28);
      const raw = buf.subarray(start, start + csize);
      if (raw.length !== csize) throw 0;
      const data = method === 0 ? raw : method === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: Math.max(size, 1) }) : null;
      if (!data || data.length !== size) throw 0;
      out.push({ name, data });
    }
    return out;
  } catch {
    throw new Error(BAD);
  }
}
