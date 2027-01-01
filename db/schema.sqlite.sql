-- Evidence Desk schema, SQLite dialect.
-- Used unchanged by: local node:sqlite, Turso (libSQL), Cloudflare D1.
-- The app also creates these tables itself on first request (db.js SCHEMA),
-- so applying this file manually is optional. It exists for inspection,
-- D1 migrations, and manual Turso setup.
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  pass_hash TEXT NOT NULL,
  created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS papers(
  id TEXT NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  abstract TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'user supplied',
  authors TEXT NOT NULL DEFAULT '',
  year TEXT NOT NULL DEFAULT '',
  doi TEXT NOT NULL DEFAULT '',
  decision TEXT NOT NULL DEFAULT 'undecided',
  decision2 TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY(user_id, id));
CREATE INDEX IF NOT EXISTS idx_papers_user ON papers(user_id);
