# 03: Log out and clean up sessions

**What to build:** An employee can end the current session without affecting other devices. Logging in again in the same browser replaces the old session, and expired sessions do not accumulate. See `../spec.md` and ADR-0001.

**Blocked by:** 02 (Protect every endpoint by default).

**Status:** done

- [x] `POST /auth/logout` deletes the current session from the database, clears the cookie using its original attributes, and returns `204`.
  - Verified by: test `tests/logout.test.ts`: "ends the current session and keeps the employee's other sessions", "clears the cookie using its original attributes, …".
- [x] After logout the old token gets `401`, while the employee's other sessions keep working.
  - Verified by: test `tests/logout.test.ts`: "ends the current session and keeps the employee's other sessions".
- [x] Logout without a valid session returns `401 unauthenticated`.
  - Verified by: test `tests/logout.test.ts`: "returns 401 without a valid session".
- [x] A successful login that carries the cookie of an existing session deletes that session and creates a new one.
  - Verified by: test `tests/logout.test.ts`: "replaces that session and keeps the employee's other sessions".
- [x] A failed login leaves the session in the cookie working.
  - Verified by: test `tests/logout.test.ts`: "keeps that session when login fails".
- [x] A successful login deletes all expired sessions, whichever employee they belong to.
  - Verified by: file `src/sessions.ts` (`createSession` deletes all rows with `expiresAt <= now`); manual run on a temporary database: an expired row inserted by hand was gone after the next login.
- [x] Deleting old sessions and creating the new one happen in one transaction.
  - Verified by: file `src/sessions.ts` (`createSession`: one immediate transaction).
- [x] Tests cover this behaviour over HTTP. Removal of expired rows is not visible over HTTP, so check it by hand or in review instead of adding a test that inspects tables.
  - Verified by: `tests/logout.test.ts` works over HTTP only; removal of expired rows was checked by hand (see above), no test inspects tables for it.
- [x] The README describes logout.
  - Verified by: file `README.md`: section Logout.
