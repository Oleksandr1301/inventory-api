# 01: Create an employee and log in

**What to build:** An administrator creates an employee with a command on the server, and that employee logs in over HTTP and receives a session cookie. This includes the first employee of a new installation. See `../spec.md` and ADR-0001.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] The project's first migration creates employees and sessions; it is applied with the existing migration script, and tests use the real migrations.
- [ ] `npm run employee:create` asks for the username, name and password. The password prompt is hidden and asks for confirmation; a password is never accepted as an argument.
- [ ] Usernames and passwords follow the spec's rules. An invalid or already taken username (ignoring letter case) or an invalid password is refused with an explanation and a non-zero exit code.
- [ ] The command is a thin wrapper around an employee management operation that takes the database.
- [ ] Passwords are stored as salted `scrypt` hashes together with their parameters, as the spec defines.
- [ ] `POST /auth/login` with correct credentials, ignoring username case, returns `200` with `id`, `username` and `name`.
- [ ] Login creates a session that expires exactly seven days later. The token is sent only in the cookie; the database stores only its SHA-256 hash.
- [ ] The `session` cookie has `HttpOnly`, `SameSite=Lax`, `Path=/` and a seven-day lifetime. It has `Secure` unless `COOKIE_SECURE=false`; an invalid value stops the server at startup.
- [ ] The app factory receives its settings as arguments, with the spec's defaults.
- [ ] An employee can have several sessions at once.
- [ ] An unknown username and a wrong password both return the same `401 invalid_credentials`, and both compute an equivalent password hash.
- [ ] Malformed JSON and missing or non-string fields return `400 invalid_request`. Unexpected errors return `500 internal_error` without details.
- [ ] Tests cover login over HTTP and the employee creation rules. The health check tests pass unchanged.
- [ ] The hidden prompt has been checked by hand.
- [ ] The README covers creating the first employee, login, and `COOKIE_SECURE`, including that browsers may drop the cookie over plain HTTP.
