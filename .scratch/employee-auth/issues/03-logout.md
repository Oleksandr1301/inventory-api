# 03: Log out and clean up sessions

**What to build:** An employee can end the current session without affecting other devices. Logging in again in the same browser replaces the old session, and expired sessions do not accumulate. See `../spec.md` and ADR-0001.

**Blocked by:** 02 (Protect every endpoint by default).

**Status:** ready-for-agent

- [ ] `POST /auth/logout` deletes the current session from the database, clears the cookie using its original attributes, and returns `204`.
- [ ] After logout the old token gets `401`, while the employee's other sessions keep working.
- [ ] Logout without a valid session returns `401 unauthenticated`.
- [ ] A successful login that carries the cookie of an existing session deletes that session and creates a new one.
- [ ] A failed login leaves the session in the cookie working.
- [ ] A successful login deletes all expired sessions, whichever employee they belong to.
- [ ] Deleting old sessions and creating the new one happen in one transaction.
- [ ] Tests cover this behaviour over HTTP. Removal of expired rows is not visible over HTTP, so check it by hand or in review instead of adding a test that inspects tables.
- [ ] The README describes logout.
