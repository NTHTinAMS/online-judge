import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { startTestServer } from './helpers.js';

test('cli demo seeds CAPDOI once', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cham-demo-'));
  const env = { ...process.env, CHAM_DB: join(dir, 'cham.db'), CHAM_DATA: dir };
  try {
    execFileSync('node', ['cli.js', 'demo'], { env });
    const again = execFileSync('node', ['cli.js', 'demo'], { env, encoding: 'utf8' });
    assert.match(again, /đã có sẵn/);
    const db = new DatabaseSync(env.CHAM_DB);
    const rows = db.prepare("SELECT * FROM problems WHERE code='CAPDOI'").all();
    assert.equal(rows.length, 1);
    const p = rows[0], groups = JSON.parse(p.groups);
    assert.equal(p.public, 1);
    assert.equal(p.time_ms, 1000);
    assert.match(p.legend, /## Dữ liệu vào/);
    assert.deepEqual(groups.map((g) => [g.dir, g.points, g.tests]), [['sample', 0, 2], ['sub1', 40, 6], ['sub2', 60, 12]]);
    const base = join(dir, 'problems', String(p.id), 'tests');
    assert.equal(readFileSync(join(base, 'sample', '1.in'), 'utf8'), '5 6\n1 5 2 4 3\n');
    assert.equal(readFileSync(join(base, 'sample', '1.out'), 'utf8'), '6\n');
    assert.ok(existsSync(join(base, 'sub2', '12.out')));
    db.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('demo problem page has each generated heading exactly once', async () => {
  const s = await startTestServer();
  try {
    execFileSync('node', ['cli.js', 'demo'], { env: { ...process.env, CHAM_DB: join(s.dataDir, 'cham.db'), CHAM_DATA: s.dataDir } });
    const text = await (await fetch(`${s.url}/problems/CAPDOI`)).text();
    for (const h of ['Ví dụ', 'Subtask']) assert.equal([...text.matchAll(new RegExp(`<h[1-6][^>]*>\\s*${h}\\s*</h[1-6]>`, 'g'))].length, 1, h);
  } finally { await s.close(); }
});
