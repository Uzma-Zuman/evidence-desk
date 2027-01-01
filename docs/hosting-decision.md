# Hosting decision: Evidence Desk (Uzma Zuman)

Date checked: 2027-01-01. Official pricing and documentation pages only,
listed under Sources. Nothing has been deployed, no account was created for
this research, and no payment card was used. This file updates
`docs/hosting-research-2027-01-01.md`, which recommended Railway first.
That recommendation is superseded for now because of the blockers below,
not because the earlier research was wrong about the limits.

## Known blockers from live attempts (1 January 2027)

- Render free asked for card verification (a temporary authorisation).
  It was not entered and no service was created.
- A Railway trial account exists for this applicant, but free and trial
  deploys were temporarily paused by Railway.
- Koyeb email codes were repeatedly invalid.
- Back4app human verification failed.
- Result: there is still no public deployment URL for this app, and no
  card may be used without explicit approval.

## Recommendation

Primary: Vercel Hobby for compute plus Turso Free for the database, in
accounts belonging to this applicant only.

- Why: both are genuinely free with no card needed to start, the database
  is durable and separate from the compute, and Turso speaks the SQLite
  dialect this app already uses, so the SQL, the scrypt password hashing
  and the hashed session tokens all stay exactly as they are.
- The adaptation is already implemented locally (see below). What remains
  is account creation and entering two environment variables, which needs
  a secure browser session by the account owner.
- Trade-offs: Vercel Hobby is for personal, non-commercial use, which fits
  a portfolio project but must be rechecked if the use ever changes.
  Functions are stateless and the filesystem is ephemeral, which is fine
  because all state now lives in Turso. Each API request makes one or a
  few HTTPS calls to Turso, so latency is higher than a local file.
  Turso free quotas block rather than bill when exceeded.

Fallback: Cloudflare Workers plus D1, also free with no card stated for
the free plan. D1 is SQLite, so the schema carries over unchanged
(`db/schema.sqlite.sql`), but the server must be rewritten as a Worker
fetch handler, static files move to Workers Static Assets, and scrypt is
not available in Workers, so password hashing must move to PBKDF2 through
WebCrypto with a stored-hash format change. The 10 ms free CPU limit per
request also needs care with password hashing cost. A template is in
`wrangler.toml.example`. This is a bigger change, so it is the fallback,
not the primary.

Second fallback: Neon Free Postgres plus the same Vercel compute. Neon
does not pause projects for inactivity (compute scales to zero after
5 minutes and wakes on the next query), which is better than Supabase for
a portfolio demo. It still needs a Postgres rewrite: placeholders change
from ? to $1..$n and a Postgres client or HTTP driver is added.
`db/schema.postgres.sql` is prepared. Supabase is the same rewrite with
the extra problem that free projects pause after about a week of low
activity and need a manual resume.

## Comparison (official pages, checked 2027-01-01)

| Option | Free limits | Card? | Sleep, pause, expiry | Persistence | Rewrite needed for this app |
|---|---|---|---|---|---|
| Turso Free (database only) | 100 databases, 5 GB storage, 500M rows read and 10M rows written per month, 3 GB syncs, 1-day point-in-time restore | No, stated on the pricing page | No pause stated; quotas block use instead of billing | Durable managed SQLite (libSQL); restore of a database deleted on Free is not guaranteed | Done: async adapter in `db.js` using the documented SQL-over-HTTP pipeline, zero new dependencies |
| Vercel Hobby (compute only) | 1M function invocations, 4 Active CPU hours, 360 GB-hours provisioned memory, 100 GB Fast Data Transfer per month; 300 second max function duration | No card needed to start; Hobby accounts cannot purchase extra usage, features pause at caps instead | No sleep in the container sense; cold starts possible; caps pause features until the next period | No durable filesystem; state must live in an external database | Done: `api/index.js` exports the existing handler, `vercel.json` rewrites routes to it |
| Cloudflare Workers Free + D1 | Workers: 100,000 requests per day, 10 ms CPU per request, 128 MB memory, static asset requests free and unlimited. D1: 10 databases, 500 MB per database, 5 GB total, 5M rows read and 100,000 rows written per day, 7-day point-in-time recovery | No card stated for the free plan on pages checked; verify at signup | No sleep; daily limits reset at 00:00 UTC and queries fail once a daily D1 limit is hit | Durable D1 storage, separate from compute | Large: Worker fetch handler, Static Assets, PBKDF2 instead of scrypt, D1 binding instead of `db.js` |
| Neon Free (database only) | 100 projects, 100 CU-hours compute per project per month, 1 GB storage per project up to 20 GB total, 5 GB egress per project per month | No, stated by Neon | Compute scales to zero after 5 minutes idle and wakes on query; exceeding compute or egress suspends the project until the next period, never bills | Durable Postgres storage | Medium: Postgres placeholders and client; schema prepared in `db/schema.postgres.sql` |
| Supabase Free (database only) | 2 active projects, 500 MB database, 5 GB egress plus 5 GB cached egress, 1 GB file storage, 50,000 monthly active auth users | No card stated on pages checked; verify at signup | Free projects pause after about 1 week of low activity; manual resume; restorable for up to 1 year; no downloadable backups on Free | Durable Postgres while the project exists | Medium: same Postgres rewrite as Neon, plus the pause problem |
| Firebase Spark | Hosting 10 GB storage and 360 MB per day transfer; Firestore 1 GiB stored, 10 GiB egress per month, 20K document writes per day; Auth email sign-in limited to 3,000 daily active users on Spark | No payment information needed for Spark; Cloud Functions require the Blaze plan, which needs a linked billing account | No sleep for Hosting or Firestore; quotas stop use when hit | Durable Firestore, but a document model, not SQL | Large: vendor model rewrite. Either client-side Firestore with security rules replacing the server, or Blaze billing for Functions, which breaks the no-card rule |
| Deno Deploy Free | 1M requests, 20 GiB egress, 10 Active CPU hours, 150 GiB-hours memory, 1 GiB KV per month | No card stated on the pricing page | Idle apps shut down after about 20 to 30 seconds | KV is key-value, not SQL; no volume storage on Free | Medium to large: Deno runtime entry point, and Turso would still be needed for SQL data. A third-party report claimed a 2027 sunset; that was not confirmed on the official pricing page checked, so verify before relying on it |
| Netlify Free | Credit based: 300 credits per month as a hard limit, shared by deploys, bandwidth and function compute (figures from secondary summaries of Netlify docs, not re-verified on an official page here) | No card for Free per those summaries; verify | Sites pause when credits run out until the next cycle | No durable filesystem; external database needed | Medium: Netlify Functions entry point plus Turso. The small shared credit pool makes it weaker than Vercel Hobby here |
| Render Free, Railway Free, Fly.io Free, HF Spaces | See `docs/hosting-research-2027-01-01.md` | Render asked for card verification in practice; Railway needs no card but deploys were paused; Fly needs a card for the recurring free allowance; Docker Spaces need a paid plan | Render spins down after 15 minutes; Railway sleeps when idle; Fly can autostop | Railway and Fly volumes are durable; Render Free disk is not | None for Railway or Fly volumes, which is why they were first choice before the blockers |

Region notes: Vercel Hobby functions run in one region, Turso and Neon
locations are chosen when the database or project is created, and
Cloudflare runs at the edge with D1 data in a chosen location. Exact
region lists were not verified from official pages in this pass, so pick
the closest available region to the expected reviewers at signup and
record the choice. None of these apps needs a specific region for
correctness.

Auth and session implications: the primary path changes nothing. Passwords
stay scrypt hashes in the users table and sessions stay hashed bearer
tokens in the sessions table, now stored in Turso instead of a local file.
Stateless functions are safe because no session state is kept in memory.
The Cloudflare fallback would change password hashing (PBKDF2) and must
keep the same session table design. Firebase would replace this auth
system entirely, which is another reason it is not recommended here.

## What was implemented locally (no accounts, no secrets)

- `db.js`: async database adapter. Local mode is the previous
  `node:sqlite` file behaviour. Remote mode uses Turso SQL over HTTP
  (`POST /v2/pipeline`) with the global fetch API only, so the app stays
  zero-dependency. Batches run as one conditional BEGIN, COMMIT or
  ROLLBACK pipeline request, keeping the previous all-or-nothing bulk
  import behaviour.
- `server.js`: all database calls now go through the adapter. Local runs
  and the existing tests are unchanged in behaviour; the health endpoint
  reports `sqlite` locally and `turso-sqlite` in remote mode.
- `api/index.js` and `vercel.json`: Vercel Node function entry point.
- `db/schema.sqlite.sql`: schema for Turso or D1 inspection and manual
  setup. The app also creates the tables itself on first request.
- `db/schema.postgres.sql`: prepared schema for the Neon or Supabase
  fallback. Not used by current code.
- `wrangler.toml.example`: Cloudflare fallback template. Not deployable
  until the Worker rewrite is done.
- `.env.example`: placeholder variable names only.
- `tests/db.test.js`: adapter tests with a mocked Turso endpoint. No
  network and no secrets.
- Test result on 2027-01-01: `npm test` passes 33 of 33 (the previous
  27 plus 6 new adapter tests). The Vercel entry handler was also smoke
  tested locally against a temporary SQLite file: health and index both
  returned 200.
- Honest limit: the Turso HTTP path has not been run against a real Turso
  database yet, because that needs an account. The request and response
  shapes follow the official Turso HTTP reference and are unit tested
  with mocks. Live verification is step 6 of the checklist below.

## Deploy checklist for the parent agent

Account creation, sign-in, human verification and any card prompt need a
secure browser takeover by the account owner. Do not enter a card. If a
step asks for one, stop and report it.

1. Create a Turso account in this applicant's name, separate from the
   other applicant. Create one database for this app and note its URL.
2. Create a database auth token for that database. Treat the token as a
   secret: it goes only into the Vercel project settings, never into the
   repository, chat, or this document.
3. Create a Vercel account in this applicant's name on the Hobby plan and
   import the GitHub repository for this app. No framework preset; the
   root `vercel.json` and `api/index.js` are already in place.
4. In the Vercel project settings, add environment variables
   `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` for the Production
   environment. No other variables are required.
5. Deploy. Do not add the URL to a portfolio or CV yet.
6. Verify on the public URL, in this order: `GET /api/health` returns
   `database` as `turso-sqlite`; register a throwaway account; log in;
   add a paper; redeploy or wait, then log in again and confirm the paper
   is still there. This proves durable storage, which is the whole point.
7. Only after step 6 passes, record the public URL in the portfolio and
   CV, and note the Turso and Vercel account names in the private tracker
   (names only, never tokens).

## Exact remaining blockers

- Turso account creation and database token creation (owner sign-in and
  any human verification).
- Vercel account creation and GitHub repository import (owner sign-in).
- Entering `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` in Vercel project
  settings. Variable names only are listed here; values must never be
  committed or pasted into chat.
- Live verification of the Turso HTTP path against the real database
  (checklist step 6).
- Railway remains a possible no-card volume host if its free deploys
  resume; the earlier `.railway` and `fly.toml` configs are untouched.

## Sources (official, checked 2027-01-01)

- Turso pricing: https://turso.tech/pricing?frequency=monthly
- Turso SQL over HTTP reference: https://docs.turso.tech/sdk/http/reference
- Vercel pricing: https://vercel.com/pricing
- Vercel Marketplace and storage partners: https://vercel.com/blog/introducing-the-vercel-marketplace
- Cloudflare Workers limits: https://developers.cloudflare.com/workers/platform/limits/
- Cloudflare D1 pricing: https://developers.cloudflare.com/d1/platform/pricing
- Cloudflare D1 limits: https://developers.cloudflare.com/d1/platform/limits/
- Neon free plan and pricing: http://neon.com/faqs/neon-pricing-since-databricks-acquisition
- Supabase pricing: https://supabase.com/pricing
- Supabase free project pausing: https://supabase.com/kb/faqs/platform/free-project-pausing
- Firebase pricing: https://firebase.google.com/pricing
- Firebase pricing plans: https://firebase.google.com/docs/projects/billing/firebase-pricing-plans
- Deno Deploy pricing: https://deno.com/deploy/pricing
- Earlier comparison (Render, Railway, Fly, HF Spaces):
  `docs/hosting-research-2027-01-01.md` in this repository
