# 02: Protect every endpoint by default

**What to build:** Only the health check and login work without a session. Everything else, including endpoints added later, requires one without being marked as protected. A logged-in employee can ask the API who they are. See `../spec.md` and ADR-0001.

**Blocked by:** 01 (Create an employee and log in).

**Status:** ready-for-agent

- [ ] The public routes are registered before a global authentication guard, and all other routes after it.
- [ ] A request with a missing, unknown or expired session gets `401 unauthenticated`.
- [ ] An unknown path returns `401` without a valid session and `404 not_found` with one.
- [ ] An unauthenticated request with a malformed body gets `401`, not `400`.
- [ ] `GET /auth/me` returns `200` with the current employee's `id`, `username` and `name`.
- [ ] A session works until just before seven days after login and is rejected from exactly seven days on, even if it was used in between. Tests fake the date instead of waiting.
- [ ] The guard makes the current employee and session available to handlers.
- [ ] `GET /health` stays public and its tests pass unchanged.
- [ ] The README describes the default protection, how to add a public or a protected route, `GET /auth/me`, and the error format.
