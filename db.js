// Database adapter for Evidence Desk.
// Local mode uses the built-in node:sqlite database file, exactly as before.
// Remote mode talks to Turso (libSQL, SQLite dialect) over its documented
// SQL-over-HTTP pipeline endpoint using only the global fetch API, so the app
// stays zero-dependency on serverless hosts with an ephemeral filesystem.
// Both modes expose the same small async interface:
//   execute(sql, args)  -> { rows, changes, lastInsertRowid }
//   batch(statements)   -> array of execute results, applied as one transaction
//   init()              -> create tables if they do not exist
//   close()
// Statements use positional "?" placeholders in both modes.
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users(
     id INTEGER PRIMARY KEY,
     email TEXT UNIQUE NOT NULL,
     pass_hash TEXT NOT NULL,
     created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions(
     token_hash TEXT PRIMARY KEY,
     user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     expires_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS papers(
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
     PRIMARY KEY(user_id, id))`,
  `CREATE INDEX IF NOT EXISTS idx_papers_user ON papers(user_id)`,
];

export function createLocalDb(dbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const raw = new DatabaseSync(dbPath);
  raw.exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;");
  const runOne = ({ sql, args = [] }) => {
    const stmt = raw.prepare(sql);
    if (/^\s*(select|with|pragma)/i.test(sql)) {
      return { rows: stmt.all(...args), changes: 0, lastInsertRowid: null };
    }
    const r = stmt.run(...args);
    return { rows: [], changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
  };
  return {
    kind: "sqlite",
    raw,
    async init() {
      for (const sql of SCHEMA) raw.exec(sql);
    },
    async execute(sql, args = []) {
      return runOne({ sql, args });
    },
    async batch(statements) {
      raw.exec("BEGIN");
      try {
        const results = statements.map(runOne);
        raw.exec("COMMIT");
        return results;
      } catch (err) {
        raw.exec("ROLLBACK");
        throw err;
      }
    },
    close() {
      raw.close();
    },
  };
}

// Encode one JavaScript value as a Hrana typed argument. Integers travel as
// strings in JSON so 64-bit values keep their precision (Turso HTTP docs).
export function encodeArg(value) {
  if (value === null || value === undefined) return { type: "null" };
  if (typeof value === "boolean") return { type: "integer", value: value ? "1" : "0" };
  if (typeof value === "number") {
    return Number.isInteger(value)
      ? { type: "integer", value: String(value) }
      : { type: "float", value };
  }
  return { type: "text", value: String(value) };
}

export function decodeValue(cell) {
  if (!cell || cell.type === "null") return null;
  if (cell.type === "integer") return Number(cell.value);
  if (cell.type === "float") return Number(cell.value);
  return cell.value;
}

export function decodeResult(result) {
  const cols = (result.cols || []).map((c) => c.name);
  const rows = (result.rows || []).map((row) => {
    const obj = {};
    cols.forEach((name, i) => {
      obj[name] = decodeValue(row[i]);
    });
    return obj;
  });
  return {
    rows,
    changes: Number(result.affected_row_count || 0),
    lastInsertRowid:
      result.last_insert_rowid === null || result.last_insert_rowid === undefined
        ? null
        : Number(result.last_insert_rowid),
  };
}

const toStmt = ({ sql, args = [] }) => ({
  sql,
  args: args.map(encodeArg),
  want_rows: true,
});

export function createTursoDb({ url, authToken, fetchImpl = fetch }) {
  if (!url || !authToken) throw new Error("TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are required");
  // The HTTP endpoint uses https:// where the database URL may use libsql://.
  const base = url.replace(/^libsql:\/\//, "https://").replace(/^turso:\/\//, "https://").replace(/\/$/, "");

  async function pipeline(requests) {
    const res = await fetchImpl(`${base}/v2/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${authToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ requests }),
    });
    if (!res.ok) throw new Error(`Turso request failed with HTTP ${res.status}`);
    const data = await res.json();
    return data.results || [];
  }

  function unwrap(entry) {
    if (!entry || entry.type === "error") {
      const message = entry && entry.error ? entry.error.message : "Unknown Turso error";
      throw new Error(message);
    }
    return entry.response;
  }

  return {
    kind: "turso",
    raw: null,
    async init() {
      await this.batch(SCHEMA.map((sql) => ({ sql })));
    },
    async execute(sql, args = []) {
      const results = await pipeline([
        { type: "execute", stmt: toStmt({ sql, args }) },
        { type: "close" },
      ]);
      return decodeResult(unwrap(results[0]).result);
    },
    // One Hrana batch request: BEGIN, each statement only if the previous one
    // succeeded, COMMIT only if the last statement succeeded, otherwise
    // ROLLBACK. This keeps the all-or-nothing behaviour of local mode.
    async batch(statements) {
      if (statements.length === 0) return [];
      const steps = [{ condition: null, stmt: toStmt({ sql: "BEGIN" }) }];
      statements.forEach((statement, i) => {
        steps.push({ condition: { type: "ok", step: i }, stmt: toStmt(statement) });
      });
      const commitStep = steps.length;
      steps.push({
        condition: { type: "ok", step: commitStep - 1 },
        stmt: toStmt({ sql: "COMMIT" }),
      });
      steps.push({
        condition: { type: "not", cond: { type: "ok", step: commitStep } },
        stmt: toStmt({ sql: "ROLLBACK" }),
      });
      const results = await pipeline([{ type: "batch", batch: { steps } }, { type: "close" }]);
      const stepResults = unwrap(results[0]).result.step_results;
      const stepErrors = unwrap(results[0]).result.step_errors;
      // Surface the first real statement error, ignoring the skipped steps
      // that follow it (their entries are null).
      for (let i = 1; i <= statements.length; i += 1) {
        if (stepErrors && stepErrors[i]) throw new Error(stepErrors[i].message);
      }
      return statements.map((_, i) => decodeResult(stepResults[i + 1]));
    },
    close() {},
  };
}

// Pick the backend from the environment. Turso wins when both variables are
// set (serverless deployment); otherwise the local SQLite file is used.
export function createDbFromEnv(env, localPath) {
  if (env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN) {
    return createTursoDb({ url: env.TURSO_DATABASE_URL, authToken: env.TURSO_AUTH_TOKEN });
  }
  return createLocalDb(localPath);
}
