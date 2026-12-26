# 01: Create an employee and log in

**What to build:** An administrator creates an employee with a command on the server, and that employee logs in over HTTP and receives a session cookie. This includes the first employee of a new installation. See `../spec.md` and ADR-0001.

**Blocked by:** None (can start immediately).

**Status:** done

- [x] The project's first migration creates employees and sessions; it is applied with the existing migration script, and tests use the real migrations.
  - Verified by: file `drizzle/0000_employees_and_sessions.sql`; `tests/test-db.ts` migrates from `drizzle/`; manual run on a temporary database: `npm run db:migrate` succeeded.
- [x] `npm run employee:create` asks for the username, name and password. The password prompt is hidden and asks for confirmation; a password is never accepted as an argument.
  - Verified by: files `src/commands/employee-create.ts`, `src/commands/prompt.ts`, `src/commands/run.ts`; manual run on a temporary database: `npm run employee:create` in a pseudo-terminal did not echo the password, refused a mismatched confirmation and refused an argument.
- [x] Usernames and passwords follow the spec's rules. An invalid or already taken username (ignoring letter case) or an invalid password is refused with an explanation and a non-zero exit code.
  - Verified by: test `tests/employees.test.ts`: "accepts the username …", "refuses the username …", "refuses a taken username, ignoring case, …", "accepts a password of … characters", "refuses a password of …", "refuses a blank name"; manual run on a temporary database: `npm run employee:create` explained the refusal and exited 1 for a taken username, a short username and a short password.
- [x] The command is a thin wrapper around an employee management operation that takes the database.
  - Verified by: files `src/commands/employee-create.ts` (input and output only), `src/employees.ts` (`createEmployee(db, …)`).
- [x] Passwords are stored as salted `scrypt` hashes together with their parameters, as the spec defines.
  - Verified by: file `src/passwords.ts` (N=2^17, r=8, p=1, 16-byte random salt); manual run on a temporary database: the stored hash starts with `scrypt$131072$8$1$`.
- [x] `POST /auth/login` with correct credentials, ignoring username case, returns `200` with `id`, `username` and `name`.
  - Verified by: test `tests/login.test.ts`: "returns the employee, ignoring username case".
- [x] Login creates a session that expires exactly seven days later. The token is sent only in the cookie; the database stores only its SHA-256 hash.
  - Verified by: file `src/sessions.ts`; test `tests/protection.test.ts`: "ends a session exactly seven days after login, even if it was used"; manual run on a temporary database: the stored hash equals SHA-256 of the cookie token, lifetime 604800000 ms.
- [x] The `session` cookie has `HttpOnly`, `SameSite=Lax`, `Path=/` and a seven-day lifetime. It has `Secure` unless `COOKIE_SECURE=false`; an invalid value stops the server at startup.
  - Verified by: test `tests/login.test.ts`: "sets a secure session cookie for seven days", "omits Secure when the secure cookie is turned off"; command `COOKIE_SECURE=yes npx tsx src/server.ts` exits 1 with an explanation; file `src/config.ts`.
- [x] The app factory receives its settings as arguments, with the spec's defaults.
  - Verified by: file `src/app.ts` (`createApp(db, { cookieSecure = true, trustProxy = 0 })`).
- [x] An employee can have several sessions at once.
  - Verified by: test `tests/login.test.ts`: "starts a separate session on every login".
- [x] An unknown username and a wrong password both return the same `401 invalid_credentials`, and both compute an equivalent password hash.
  - Verified by: test `tests/login.test.ts`: "returns the same 401 for …"; file `src/employees.ts` (`verifyCredentials` hashes for an unknown username too).
- [x] Malformed JSON and missing or non-string fields return `400 invalid_request`. Unexpected errors return `500 internal_error` without details.
  - Verified by: test `tests/login.test.ts`: "returns 400 for …", "returns 500 without details when something unexpected fails".
- [x] Tests cover login over HTTP and the employee creation rules. The health check tests pass unchanged.
  - Verified by: command `npm test` (169 passed): `tests/login.test.ts`, `tests/employees.test.ts`, `tests/health.test.ts`; `git log -- tests/health.test.ts` shows only the skeleton commit.
- [x] The hidden prompt has been checked by hand.
  - Verified by: checked by hand by the user (`employee:create`).
- [x] The README covers creating the first employee, login, and `COOKIE_SECURE`, including that browsers may drop the cookie over plain HTTP.
  - Verified by: file `README.md`: sections Setup, Employees, Configuration, Login.
