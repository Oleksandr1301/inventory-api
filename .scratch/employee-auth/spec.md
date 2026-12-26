# Employee authentication

Status: ready-for-agent

## Problem Statement

Anyone who can reach the inventory API can call every endpoint. The shop is about to put real inventory operations behind this API, and only its employees should be able to use them. The API also has no notion of who is making a request.

## Solution

An employee logs in with a username and password and gets a session that lasts seven days. The browser keeps the session token in a cookie, so later requests are authenticated automatically until the employee logs out or the session ends.

Every endpoint is protected unless it is explicitly public. The only public endpoints are the health check and login. There is no registration: an administrator manages employees with commands run on the server.

## User Stories

### Logging in

1. As an employee, I want to log in with my username and password, so that I can use the inventory API.
2. As an employee, I want letter case in my username to be ignored, so that a capital letter does not stop me from logging in.
3. As an employee, I want login to return my id, username and name, so that the client can show who is logged in.
4. As an employee, I want to stay logged in for seven days, so that I do not enter my password every shift.
5. As an employee, I want to be logged in on several devices at once, so that logging in on one does not log me out of another.
6. As an employee, I want a new login in the same browser to replace my old session, so that abandoned sessions do not pile up.
7. As an employee, I want a failed login to leave my current session alone, so that a typo does not log me out.
8. As an employee, I want a clear error code when my credentials are wrong, so that the client can show a useful message.
9. As an employee, I want a clear error code when I have made too many attempts, so that I know to wait.

### Using a session

10. As an employee, I want my requests to be authenticated by the cookie, so that the client does not have to handle the token.
11. As an employee, I want to ask the API who I am, so that the client can restore its state after a page reload.
12. As an employee, I want to log out, so that nobody else can use my session on a shared device.
13. As an employee, I want logout to end only the current session, so that my other devices stay logged in.
14. As an employee, I want an expired session to be rejected with `401 unauthenticated`, like any request without a valid session, so that the client can send me to the login page.

### Managing employees

15. As an administrator, I want to create an employee from the command line, so that I control who has access.
16. As an administrator, I want to create the first employee the same way as any other, so that a new installation needs no special setup.
17. As an administrator, I want invalid or already taken usernames to be refused with an explanation, so that I can correct them.
18. As an administrator, I want to type passwords into a hidden prompt and confirm them, so that they do not end up in shell history and typos are caught.
19. As an administrator, I want passwords that are too short or too long to be refused, so that every employee has a reasonable password.
20. As an administrator, I want to set a new password for an employee who forgot theirs, so that they can work again.
21. As an administrator, I want a password reset to end all of that employee's sessions, so that anyone who had the old password loses access.
22. As an administrator, I want to deactivate an employee who left, so that they lose access immediately.
23. As an administrator, I want a deactivated employee's record and username to be kept, so that future history still points to the right person.
24. As an administrator, I want to activate a deactivated employee, so that someone who returns can work again.
25. As an administrator, I want a clear error when I name an employee who does not exist, so that I notice typos.

### Security and operations

26. As the shop owner, I want every new endpoint to require authentication by default, so that forgetting to protect one does not expose data.
27. As the shop owner, I want login failures to look the same whatever the cause, so that nobody can discover valid usernames.
28. As the shop owner, I want repeated failed logins to be limited, so that passwords cannot be guessed at speed.
29. As the shop owner, I want passwords and session tokens to be stored only as hashes, so that a leaked database file does not give access.
30. As the shop owner, I want unknown paths to require authentication too, so that outsiders cannot map the API.
31. As an operator, I want the health check to stay public and unchanged, so that existing monitoring keeps working.
32. As an operator, I want expired sessions to be removed without a background job, so that the table does not grow forever.
33. As an operator, I want to configure the secure cookie and trusted proxies, so that the API works behind an HTTPS reverse proxy.
34. As a developer, I want to turn off the secure cookie locally, so that I can work over plain HTTP.

## Implementation Decisions

Terms follow `GLOSSARY.md`. Session design follows ADR-0001.

### Protection by default

- The app registers the health check and login first, then a global authentication guard, then everything else. A route added after the guard is protected without further action.
- The guard finds the session by the hash of the cookie token, checks that it has not expired and that the employee is active, and makes the current employee and session available to handlers. Otherwise it responds `401 unauthenticated`.
- Unknown paths give `401` without a valid session and `404 not_found` with one.
- Request bodies on protected routes are parsed after the guard, so an unauthenticated request with a malformed body still gets `401`.

### HTTP contract

| Request | Success | Errors |
| --- | --- | --- |
| `POST /auth/login` with JSON `username`, `password` | `200` with `id`, `username`, `name`; sets the cookie | `400`, `401`, `429` |
| `POST /auth/logout` | `204`; clears the cookie | `401` |
| `GET /auth/me` | `200` with `id`, `username`, `name` | `401` |

- Errors are JSON objects with a single `error` code: `invalid_request` (400), `unauthenticated` (401), `invalid_credentials` (401), `not_found` (404), `too_many_attempts` (429), `internal_error` (500). The health check keeps its current responses.
- Login returns `invalid_request` for malformed JSON and for a missing or non-string field. A string that merely breaks the username or password rules is treated as wrong credentials.
- `GET` endpoints never change data. Together with `SameSite=Lax`, this is the CSRF protection.

### Employees

- An employee has an id, a unique username, a name, a password hash, a creation time and an optional deactivation time.
- Usernames are 3–32 characters: ASCII letters, digits, `.`, `_`, `-`. They are lowercased before being stored or looked up.
- Passwords are 12–128 characters with no composition rules.
- An employee management module exposes four operations that take the database: create, set password, deactivate and activate. It owns validation and reports a taken username or an unknown employee as distinct errors.
- Setting a password and deactivating each delete all of the employee's sessions in the same transaction as the change.
- Activating restores access with the existing password. It does not restore sessions.

### Commands

- `employee:create`, `employee:set-password`, `employee:deactivate` and `employee:activate` are npm scripts that run from source, as `db:migrate` does.
- They are thin wrappers: read input, call the employee management module, print the result, and exit with a non-zero code on failure.
- Passwords are read from a hidden prompt, entered twice, and never accepted as an argument.

### Passwords

- Passwords are hashed with Node's built-in asynchronous `scrypt` and a random salt per password. Parameters: N = 2^17, r = 8, p = 1. Node's default `maxmem` is too low for these and must be raised.
- The parameters and salt are stored with the hash, so they can be strengthened later. Hashes are compared in constant time.
- When the username is unknown or the employee is deactivated, login still performs an equivalent hash computation, so response time does not reveal the cause.

### Sessions

- A session has the SHA-256 hash of its token, its employee, a creation time and an expiry time exactly seven days after login. Using a session never changes its expiry.
- The token is 256 random bits. It is sent only in the cookie and never stored or logged.
- The cookie is named `session`, with `HttpOnly`, `SameSite=Lax`, `Path=/`, a seven-day lifetime, and `Secure` according to configuration.
- A successful login does the following in one transaction: checks that the employee is still active and the password hash has not changed since it was verified, deletes all expired sessions, deletes the session from the request's cookie if there is one, and creates the new session. The check matters because password verification is asynchronous and a deactivation or reset may happen meanwhile.
- Logout deletes the current session.

### Login attempt limit

- Limits are kept in process memory, per pair of lowercased username and client IP.
- Five failed attempts are allowed in a 15-minute window that starts with the first failure. Further attempts get `429` without checking the password, and do not extend the window.
- Attempts in progress count towards the limit, so parallel requests cannot bypass it. A successful login clears the counter.
- Requests rejected as `invalid_request` do not count. Unknown usernames do.
- Expired counters are discarded, so memory does not grow without bound.
- Each app instance has its own limiter.

### Configuration

- `COOKIE_SECURE`: `true` by default; set to `false` for local development over HTTP.
- `TRUST_PROXY`: the number of trusted reverse proxies, `0` by default. It determines the client IP used by the limiter.
- Invalid values stop the server at startup with a clear message.
- The app factory receives these settings as arguments, with the defaults above, instead of reading the environment.

### Database and documentation

- This feature adds the project's first tables and first migration, generated and applied with the existing scripts. The server does not migrate at startup.
- The README gains the new commands, variables and endpoints, plus the steps to create the first employee.

## Testing Decisions

- Good tests check behaviour visible from outside: status codes, response bodies, cookies and whether later requests succeed. They do not inspect tables or mock internal modules.
- There are two agreed seams:
  1. **HTTP requests to the app** created with a temporary SQLite database. This is the existing seam; the health check tests are the prior art.
  2. **The employee management operations**, which take the database. Tests use them to set up employees and observe their effects through HTTP.
- Test databases are prepared with the real migrations.
- Time-dependent behaviour (session expiry, attempt window) is tested by faking the current date, not by waiting.
- HTTP tests cover:
  - login success, response body and cookie attributes, with `Secure` on and off;
  - identical responses for an unknown username, a wrong password and a deactivated employee;
  - invalid requests;
  - `401` on protected and unknown paths without a session, and `404` on unknown paths with one;
  - `GET /auth/me` and logout, including that other sessions survive logout;
  - a new login replacing the session in the cookie, and a failed login keeping it;
  - a session that works just before seven days and fails at seven days despite being used;
  - the attempt limit: the sixth attempt, separate usernames, separate client IPs behind a trusted proxy, parallel attempts, window expiry and reset on success.
- Employee operation tests cover username and password rules, case-insensitive uniqueness, unknown employees, and the effects of set password, deactivate and activate on login and existing sessions.
- The health check tests must pass unchanged.
- One test must show that a route is protected without being marked as such; the unknown-path test does this.
- The commands themselves have no automated tests. Check the hidden prompt by hand.
- Equal response time is not asserted automatically, because such tests are unreliable.

## Out of Scope

- Registration, including by invitation.
- Roles and permissions.
- Employees changing their own password, and password reset by email.
- Endpoints for managing employees.
- Session renewal, "remember me", listing sessions and logging out of all devices.
- CORS, clients on another site and non-browser authentication such as API keys.
- Attempt limits that survive a restart or are shared between processes.
- Setting up the HTTPS reverse proxy.
- Any inventory functionality.

## Further Notes

- An administrator who types a password for an employee knows that password. This is accepted for a small shop; an employee can type their own at the prompt.
- If `TRUST_PROXY` stays `0` behind a proxy, all clients appear to share one IP. Anyone could then lock an employee out by repeatedly failing to log in with their username.
- `COOKIE_SECURE=true` over plain HTTP makes login look successful while the browser drops the cookie. The README should mention this.
