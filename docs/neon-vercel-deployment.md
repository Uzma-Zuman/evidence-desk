# Evidence Desk: Vercel + Neon Postgres (free alternative to Turso)

Why: Vercel functions have an ephemeral filesystem, so the local SQLite
file cannot persist accounts/data. Neon free Postgres is durable, needs no
card to start, and the Vercel Neon integration injects `DATABASE_URL`.

## Architecture (zero new dependencies)
- `db.js` precedence: `DATABASE_URL` / `NEON_DATABASE_URL` (Neon) >
  Turso (`TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN`) > local SQLite file.
- Neon mode speaks the Neon serverless HTTP protocol directly with
  `fetch`: `POST https://api.<host-rest>/sql`, header
  `Neon-Connection-String`, body `{query, params}`, or
  `{queries:[...]}` for a non-interactive transaction batch.
  No `pg` or `@neondatabase/serverless` dependency.
- `?` placeholders are translated to `$1..$n` (quote-aware); user insert
  gets `RETURNING id`; int8 values are coerced to JS numbers; Postgres
  unique violation (23505) is normalised to `UNIQUE...` so existing
  409 handling is unchanged.
- Schema: `db/schema.postgres.sql`, applied by `init()` on first request
  (`CREATE TABLE IF NOT EXISTS`, safe to re-run). Health endpoint reports
  `"database":"neon-postgres"`.
- Local development and tests still use the SQLite file unchanged.

## Deploy steps (separate Neon + Vercel account per applicant)
1. Push this repo to the owner's GitHub.
2. Vercel: import repo (Hobby/free). Add Neon from Vercel Marketplace /
   Storage, or create a free Neon project and paste its pooled
   connection string as `DATABASE_URL` in Vercel env settings.
   Never commit the real connection string.
3. Deploy. Verify `GET /api/health` shows `neon-postgres`, register,
   save data, redeploy, confirm the record survives (persistence proof).
4. Stop and report if any signup asks for a card or paid plan.

## Limits / honesty
- Mock-tested only until a real Neon project is connected; the HTTP
  shapes follow Neon's documented serverless protocol.
- Neon free tier quotas/scale-to-zero apply; first query after idle may
  be slower. Hobby plan is personal/non-commercial.
