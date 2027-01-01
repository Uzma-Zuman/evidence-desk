// Adapter tests. The Turso side is tested against a mocked fetch that
// returns documented pipeline response shapes. No network, no secrets.
import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createLocalDb, createTursoDb, encodeArg, decodeResult } from "../db.js";

test("encodeArg types values for the Hrana pipeline", () => {
  assert.deepEqual(encodeArg(null), { type: "null" });
  assert.deepEqual(encodeArg(42), { type: "integer", value: "42" });
  assert.deepEqual(encodeArg(1.5), { type: "float", value: 1.5 });
  assert.deepEqual(encodeArg("text"), { type: "text", value: "text" });
  assert.deepEqual(encodeArg(true), { type: "integer", value: "1" });
});

test("decodeResult maps cols and typed cells to row objects", () => {
  const out = decodeResult({
    cols: [{ name: "id" }, { name: "email" }, { name: "note" }],
    rows: [[{ type: "integer", value: "7" }, { type: "text", value: "a@example.com" }, { type: "null" }]],
    affected_row_count: 1,
    last_insert_rowid: "7",
  });
  assert.deepEqual(out.rows, [{ id: 7, email: "a@example.com", note: null }]);
  assert.equal(out.changes, 1);
  assert.equal(out.lastInsertRowid, 7);
});

test("local adapter executes, batches and rolls back on error", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "evidence-db-"));
  const store = createLocalDb(path.join(dir, "t.db"));
  await store.init();
  const r = await store.execute(
    "INSERT INTO users(email,pass_hash,created_at) VALUES(?,?,?)",
    ["a@example.com", "salt:hash", new Date().toISOString()],
  );
  assert.equal(r.lastInsertRowid, 1);
  await assert.rejects(
    store.batch([
      { sql: "INSERT INTO users(email,pass_hash,created_at) VALUES(?,?,?)", args: ["b@example.com", "s:h", "2027-01-01"] },
      { sql: "INSERT INTO users(email,pass_hash,created_at) VALUES(?,?,?)", args: ["a@example.com", "s:h", "2027-01-01"] },
    ]),
    /UNIQUE/,
  );
  const { rows } = await store.execute("SELECT email FROM users ORDER BY id");
  assert.deepEqual(rows.map((x) => x.email), ["a@example.com"]);
  store.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

function mockFetch(handler) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) });
    return { ok: true, status: 200, json: async () => handler(calls[calls.length - 1].body) };
  };
  return { calls, fetchImpl };
}

test("turso adapter posts execute plus close to the https pipeline URL", async () => {
  const { calls, fetchImpl } = mockFetch(() => ({
    results: [
      { type: "ok", response: { type: "execute", result: { cols: [{ name: "id" }], rows: [[{ type: "integer", value: "3" }]], affected_row_count: 0, last_insert_rowid: null } } },
      { type: "ok", response: { type: "close" } },
    ],
  }));
  const store = createTursoDb({ url: "libsql://example-db.turso.io", authToken: "test-token", fetchImpl });
  const out = await store.execute("SELECT id FROM users WHERE email=?", ["a@example.com"]);
  assert.equal(calls[0].url, "https://example-db.turso.io/v2/pipeline");
  assert.equal(calls[0].options.headers.Authorization, "Bearer test-token");
  assert.equal(calls[0].body.requests[0].stmt.args[0].value, "a@example.com");
  assert.equal(calls[0].body.requests[1].type, "close");
  assert.deepEqual(out.rows, [{ id: 3 }]);
});

test("turso batch wraps statements in conditional BEGIN COMMIT ROLLBACK steps", async () => {
  const empty = { cols: [], rows: [], affected_row_count: 1, last_insert_rowid: null };
  const { calls, fetchImpl } = mockFetch(() => ({
    results: [
      { type: "ok", response: { type: "batch", result: { step_results: [empty, empty, empty, empty, null], step_errors: [null, null, null, null, null] } } },
      { type: "ok", response: { type: "close" } },
    ],
  }));
  const store = createTursoDb({ url: "https://example-db.turso.io", authToken: "test-token", fetchImpl });
  await store.batch([
    { sql: "DELETE FROM papers WHERE user_id=?", args: [1] },
    { sql: "DELETE FROM papers WHERE user_id=?", args: [2] },
  ]);
  const steps = calls[0].body.requests[0].batch.steps;
  assert.equal(steps[0].stmt.sql, "BEGIN");
  assert.deepEqual(steps[1].condition, { type: "ok", step: 0 });
  assert.equal(steps[3].stmt.sql, "COMMIT");
  assert.deepEqual(steps[3].condition, { type: "ok", step: 2 });
  assert.equal(steps[4].stmt.sql, "ROLLBACK");
  assert.deepEqual(steps[4].condition, { type: "not", cond: { type: "ok", step: 3 } });
});

test("turso adapter surfaces statement errors", async () => {
  const { fetchImpl } = mockFetch(() => ({
    results: [
      { type: "error", error: { message: "UNIQUE constraint failed: users.email" } },
      { type: "ok", response: { type: "close" } },
    ],
  }));
  const store = createTursoDb({ url: "https://example-db.turso.io", authToken: "test-token", fetchImpl });
  await assert.rejects(store.execute("INSERT INTO users(email) VALUES(?)", ["a@example.com"]), /UNIQUE/);
});

// --- Neon Postgres HTTP adapter (mocked fetch, no network/secrets) ---
import { createNeonDb, createDbFromEnv, toPgPlaceholders, neonEndpoint } from "../db.js";
const NEON_CS = "postgresql://user:pass@ep-example-123-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require";
test("neon placeholders, endpoint derivation and env precedence", () => {
  assert.equal(toPgPlaceholders("SELECT '?' , ? , ?"), "SELECT '?' , $1 , $2");
  assert.equal(neonEndpoint(NEON_CS), "https://api.eu-central-1.aws.neon.tech/sql");
  assert.equal(createDbFromEnv({ DATABASE_URL: NEON_CS }, "/tmp/x.db").kind, "neon");
  assert.equal(createDbFromEnv({ NEON_DATABASE_URL: NEON_CS, TURSO_DATABASE_URL: "libsql://x", TURSO_AUTH_TOKEN: "t" }, "/tmp/x.db").kind, "neon");
});
test("neon execute posts query+params, RETURNING id, int8 coercion", async () => {
  const { calls, fetchImpl } = mockFetch(() => ({ rows: [{ id: "7" }], fields: [{ name: "id", dataTypeID: 20 }], rowCount: 1, command: "INSERT" }));
  const store = createNeonDb({ connectionString: NEON_CS, fetchImpl });
  const r = await store.execute("INSERT INTO users(email,pass_hash,created_at) VALUES(?,?,?)", ["a@example.com", "s:h", "2027-01-01"]);
  assert.equal(calls[0].url, "https://api.eu-central-1.aws.neon.tech/sql");
  assert.equal(calls[0].options.headers["Neon-Connection-String"], NEON_CS);
  assert.match(calls[0].body.query, /VALUES\(\$1,\$2,\$3\) RETURNING id$/);
  assert.deepEqual(calls[0].body.params, ["a@example.com", "s:h", "2027-01-01"]);
  assert.equal(r.lastInsertRowid, 7); assert.equal(r.changes, 1);
});
test("neon batch sends one transaction queries payload; init uses PG schema", async () => {
  const { calls, fetchImpl } = mockFetch((body) => ({ results: body.queries.map(() => ({ rows: [], fields: [], rowCount: 1 })) }));
  const store = createNeonDb({ connectionString: NEON_CS, fetchImpl });
  await store.init();
  assert.equal(calls[0].body.queries.length, 4);
  assert.match(calls[0].body.queries[0].query, /GENERATED ALWAYS AS IDENTITY/);
  const out = await store.batch([{ sql: "DELETE FROM papers WHERE user_id=?", args: [1] }, { sql: "DELETE FROM papers WHERE user_id=?", args: [2] }]);
  assert.equal(out.length, 2); assert.match(calls[1].body.queries[1].query, /\$1/);
});
test("neon unique violation normalised to UNIQUE for register 409 path", async () => {
  const fetchImpl = async () => ({ ok: false, status: 400, json: async () => ({ message: 'duplicate key value violates unique constraint "users_email_key"', code: "23505" }) });
  const store = createNeonDb({ connectionString: NEON_CS, fetchImpl });
  await assert.rejects(store.execute("INSERT INTO users(email,pass_hash,created_at) VALUES(?,?,?)", ["a@example.com", "s:h", "t"]), /UNIQUE/);
});
