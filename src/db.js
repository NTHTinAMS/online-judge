import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, name TEXT NOT NULL, pass TEXT NOT NULL, setter INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS problems(id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, title TEXT NOT NULL, legend TEXT NOT NULL DEFAULT '', input TEXT NOT NULL DEFAULT '', output TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', time_ms INTEGER NOT NULL DEFAULT 1000, memory_mb INTEGER NOT NULL DEFAULT 256, public INTEGER NOT NULL DEFAULT 0, groups TEXT NOT NULL DEFAULT '[]', has_checker INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS contests(id INTEGER PRIMARY KEY, name TEXT NOT NULL, format TEXT NOT NULL CHECK(format IN ('icpc','ioi')), start_at INTEGER NOT NULL, end_at INTEGER NOT NULL, invite_code TEXT, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS contest_problems(contest_id INTEGER NOT NULL REFERENCES contests(id), problem_id INTEGER NOT NULL REFERENCES problems(id), position INTEGER NOT NULL, PRIMARY KEY(contest_id, problem_id));
CREATE TABLE IF NOT EXISTS participants(contest_id INTEGER NOT NULL REFERENCES contests(id), user_id INTEGER NOT NULL REFERENCES users(id), joined_at INTEGER NOT NULL, PRIMARY KEY(contest_id, user_id));
CREATE TABLE IF NOT EXISTS submissions(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), problem_id INTEGER NOT NULL REFERENCES problems(id), contest_id INTEGER REFERENCES contests(id), lang TEXT NOT NULL, source TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued', verdict TEXT, score INTEGER, time_ms INTEGER, memory_kb INTEGER, results TEXT NOT NULL DEFAULT '[]', compile_log TEXT, rejudge INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sub_queue ON submissions(status, rejudge, id);
CREATE INDEX IF NOT EXISTS sub_user ON submissions(user_id, problem_id);
`;

export function openDb(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  db.exec(SCHEMA);
  // The statement is one markdown field now: fold the old input/output/notes columns into legend once.
  db.exec(`UPDATE problems SET legend = ltrim(legend
      || CASE WHEN input <> '' THEN char(10, 10) || '## Dữ liệu vào' || char(10, 10) || input ELSE '' END
      || CASE WHEN output <> '' THEN char(10, 10) || '## Kết quả' || char(10, 10) || output ELSE '' END
      || CASE WHEN notes <> '' THEN char(10, 10) || notes ELSE '' END, char(10)),
    input = '', output = '', notes = ''
    WHERE input <> '' OR output <> '' OR notes <> ''`);
  return db;
}
