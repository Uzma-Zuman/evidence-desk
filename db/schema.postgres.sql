-- Evidence Desk schema, Postgres dialect (Neon on Vercel, preferred remote).
-- Applied automatically by db.js init() (PG_SCHEMA) on first request;
-- this file is the same DDL for manual inspection / migration.
-- Placeholders ? are translated to $1..$n by the Neon HTTP adapter.
CREATE TABLE IF NOT EXISTS users(
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  pass_hash TEXT NOT NULL,
  created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(
  token_hash TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS papers(
  id TEXT NOT NULL,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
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
