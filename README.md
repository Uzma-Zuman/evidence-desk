# Evidence Desk

Local research-paper triage for Uzma Zuman: rank papers by relevance to a question, detect stated claims, and surface missing evidence signals before trusting an abstract.

**Status:** AI-assisted full-stack prototype, January 2027. Verified locally end to end. Not yet published to GitHub or deployed publicly, see blockers in docs/completion-checklist.md. Sample records are synthetic and labelled. This is not peer review, not a systematic review, and not proof that any claim is true.

## Features
- TF-IDF cosine relevance implemented from scratch (`engine.js`, no dependencies)
- Claim-sentence detection with number/comparator flags
- Evidence signals: sample size, split, metric, baseline, limitations, code/data availability
- Near-duplicate detection, keyword extraction, readability stats
- Add papers manually or import CSV (`title,abstract`), JSON, BibTeX (`.bib`) or RIS (`.ris`) with authors, year and DOI extraction
- Screening workflow: include/exclude/maybe decisions with reasons, PRISMA-style flow count, optional second reviewer with Cohen's kappa, CSV screening-log export
- Merge exact DOI/title duplicates, keeping the fuller record
- Full-stack mode: Node backend (`server.js`, built-ins only), SQLite persistent database, account registration and login with scrypt password hashing and hashed session tokens, per-user paper isolation
- REST API: auth, papers CRUD, bulk save, import, rank, merge duplicates, Markdown/CSV/JSON export, health check
- Local mode still works in browser localStorage without an account; no tracking
- Export triage as Markdown or JSON with honesty warning embedded
- Accessible: skip link, live status region, focus outlines, 44px targets, reduced-motion support

## Run
```bash
npm start          # full-stack app on http://127.0.0.1:8000 (PORT, EVIDENCE_DB env)
npm test           # 27 tests: 21 engine + 6 end-to-end API/database/auth
```
Docker: `docker build -t evidence-desk . && docker run -p 8000:8000 evidence-desk`
Deployment package: `Dockerfile`, `render.yaml` (free web service, health check /api/health), `.env.example`, CI workflow. Note free-tier disks may be ephemeral, so SQLite data can reset on redeploy unless a persistent disk or hosted database is attached. Demo video: `docs/evidence-desk-demo.mp4` (35s vertical, frames from a real local API workflow, synthetic records labelled).

## Limitations
Heuristics read only the abstract pasted. "Missing signal" means not stated there, not absent from the paper. English tokenisation only. Verify every paper at its original source; never cite a paper you have not read.

## Personal contribution tasks for Uzma
See `docs/defence-and-tasks.md` and `docs/learning-tasks-v2.md`: explain TF-IDF, screen 10 real papers read, second-reviewer kappa exercise, change priority weights and justify, add a new evidence signal with a test.


Deployment: Vercel + Neon Postgres is the preferred free remote option (see `docs/neon-vercel-deployment.md`); Turso and local SQLite remain supported fallbacks.
