# 02: Protect every endpoint by default

**What to build:** Only the health check and login work without a session. Everything else, including endpoints added later, requires one without being marked as protected. A logged-in employee can ask the API who they are. See `../spec.md` and ADR-0001.

**Blocked by:** 01 (Create an employee and log in).

**Status:** done

- [x] The public routes are registered before a global authentication guard, and all other routes after it.
  - Verified by: file `src/app.ts`.
- [x] A request with a missing, unknown or expired session gets `401 unauthenticated`.
  - Verified by: test `tests/protection.test.ts`: "returns 401 from GET /auth/me with …", "ends a session exactly seven days after login, even if it was used".
- [x] An unknown path returns `401` without a valid session and `404 not_found` with one.
  - Verified by: test `tests/protection.test.ts`: "returns 401 for an unknown path without a session", "returns 404 for an unknown path with a session".
- [x] An unauthenticated request with a malformed body gets `401`, not `400`.
  - Verified by: test `tests/protection.test.ts`: "returns 401, not 400, for a malformed body without a session".
- [x] `GET /auth/me` returns `200` with the current employee's `id`, `username` and `name`.
  - Verified by: test `tests/protection.test.ts`: "returns the current employee from GET /auth/me".
- [x] A session works until just before seven days after login and is rejected from exactly seven days on, even if it was used in between. Tests fake the date instead of waiting.
  - Verified by: test `tests/protection.test.ts`: "ends a session exactly seven days after login, even if it was used" (fake date).
- [x] The guard makes the current employee and session available to handlers.
  - Verified by: file `src/authentication.ts` (sets `req.employee` and `req.session`), used in `src/routes/auth.ts`.
- [x] `GET /health` stays public and its tests pass unchanged.
  - Verified by: test `tests/health.test.ts`: "responds 200 when the server and database work", "responds 503 when the database is unavailable"; `git log -- tests/health.test.ts` shows only the skeleton commit.
- [x] The README describes the default protection, how to add a public or a protected route, `GET /auth/me`, and the error format.
  - Verified by: file `README.md`: sections Authentication, Adding a route, Current employee, Errors.
