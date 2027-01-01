# Deployment prep (not yet deployed)

Status: local prototype, AI-assisted, January 2027. Nothing here is live until the
repository is created under Uzma's GitHub account and the Pages URL is verified.

## Option A: GitHub Pages via Actions (prepared)
1. Create public repo `evidence-desk` in Uzma's account (batched GitHub session).
2. Push this folder as repo root. Secret-scan first (no keys, no private data).
3. Settings > Pages > Source: GitHub Actions. `.github/workflows/pages.yml`
   runs `npm test` (21 tests) and only deploys if they pass.
4. Verify live URL loads, import a .bib file, make a decision, export CSV.
5. Only then update portfolio, CV and LinkedIn with the verified URL.

## Option B: branch deploy
Settings > Pages > Deploy from branch `main`, root folder. No build step;
plain HTML/CSS/JS modules.

## Checks before publishing
- [ ] npm test passes (21/21 at prep time)
- [ ] No secrets or personal data in repo (scan clean at prep time)
- [ ] Synthetic samples remain labelled; honest-scope banner visible
- [ ] Screenshots captured from the live URL, not mocked
- [ ] Uzma has completed learning tasks in docs/learning-tasks-v2.md
