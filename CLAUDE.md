## Agent skills

### Issue tracker

Issues and specs live as local markdown files under `.scratch/<feature-slug>/`. See `docs/agents/issue-tracker.md`.

Completed features: `.scratch/employee-auth/`, `.scratch/stock/`. Learn how they work from the code, `README.md`, `GLOSSARY.md` and `docs/adr/`; do not read their specs or tickets unless the user asks.

### Triage labels

The five default roles: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Ticket workflow

After `implement`, the ticket waits for the user's review. Mark it done only when the user says the review has passed. Then, before marking it done, go through every item of the ticket: mark the completed ones `[x]` and write under each, in English, how it was verified (a test, a file or a command). Leave unfulfilled or unverified items unchecked and tell the user about them. After that:

1. Commit all of the ticket's uncommitted changes.
2. Close the ticket:
   - **Markdown ticket**: set `Status: done` in its file, commit that change, then push the commits.
   - **GitHub issue**: push the commits first, then close the issue.

Write commit messages in English, in Conventional Commits format. In a ticket's commits, include its number and name (e.g. `01-register`), or the issue number for GitHub Issues (e.g. `#42`).
