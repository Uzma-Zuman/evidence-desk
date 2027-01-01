# Evidence Desk completion checklist (verified 2027-01-01)

- [x] Complete functional source code (engine.js, app.js, index.html, styles.css, server.js)
- [x] Working frontend and backend (Node built-ins, REST API)
- [x] Persistent database (SQLite via node:sqlite, users/sessions/papers, per-user isolation)
- [x] Auth and validation (scrypt hashing, hashed session tokens, email/password/paper validation, security headers)
- [x] Real core functionality (TF-IDF rank, claims, evidence signals, BibTeX/RIS/CSV/JSON import, screening, kappa, merge, exports)
- [x] Automated tests passing (27/27: 21 engine + 6 end-to-end)
- [x] End-to-end workflow verified locally (register, login, import, rank, screen, export, delete, logout, isolation)
- [x] Security checks (secret scan clean, static allowlist, body size limit, no secrets in repo)
- [x] Demo video prepared (docs/evidence-desk-demo.mp4, 1080x1920, 35s, real local API workflow outputs, synthetic records labelled; screencast-style frames because no browser recorder in this environment)
- [x] Deployment package (Dockerfile, render.yaml, .env.example, CI workflow)
- [ ] Public GitHub repository verified: BLOCKER needs batched Uzma GitHub browser session (account switching limit), create evidence-desk repo, upload, enable CI
- [ ] Public deployment verified: BLOCKER needs Uzma hosting account (Render or similar) secure signup, then deploy Docker service and verify URL and /api/health
- [ ] Portfolio entry published with live links: after GitHub and deployment URLs exist
- [ ] LinkedIn post published: after verified completion and approval, natural caption, no em dash

Honest status: AI-assisted prototype. Uzma personal tasks in docs/learning-tasks-v2.md before claiming independent completion.
