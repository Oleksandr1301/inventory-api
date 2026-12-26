# 05: Limit failed login attempts

**What to build:** After five failed logins for the same username from the same IP address, further attempts are refused until a 15-minute window ends, so passwords cannot be guessed at speed. See `../spec.md`.

**Blocked by:** 01 (Create an employee and log in).

**Status:** done

- [x] After five failed attempts, the sixth for the same username and IP gets `429 too_many_attempts`, even with the correct password, and the password is not checked.
  - Verified by: test `tests/login-limit.test.ts`: "refuses the sixth attempt without checking the password".
- [x] The window starts at the first failure and lasts 15 minutes. Refused attempts do not extend it, and login works again once it ends.
  - Verified by: test `tests/login-limit.test.ts`: "allows login again 15 minutes after the first failure, despite refused attempts", "allows five more failures in a new window".
- [x] A successful login clears the counter.
  - Verified by: test `tests/login-limit.test.ts`: "clears the counter on a successful login".
- [x] Usernames that differ only in letter case share a counter. Different usernames and different IPs do not.
  - Verified by: test `tests/login-limit.test.ts`: "shares the counter between usernames that differ only in letter case", "counts different usernames separately", "tells clients behind one trusted proxy apart".
- [x] Unknown usernames count like existing ones; `invalid_request` responses do not count.
  - Verified by: test `tests/login-limit.test.ts`: "counts attempts with an … username", "does not count invalid requests".
- [x] Attempts in progress count, so parallel requests cannot get more than five password checks.
  - Verified by: test `tests/login-limit.test.ts`: "checks at most five passwords when attempts arrive in parallel".
- [x] Counters live in memory, separately for each app instance, and expired ones are discarded.
  - Verified by: test `tests/login-limit.test.ts`: "counts separately in each app"; file `src/login-limiter.ts` (in-memory `Map`, `discardExpired`).
- [x] `TRUST_PROXY` sets the number of trusted reverse proxies, `0` by default. An invalid value stops the server at startup.
  - Verified by: file `src/config.ts` (default 0); command `TRUST_PROXY=-1 npx tsx src/server.ts` exits 1 with an explanation.
- [x] With `TRUST_PROXY=0`, a forged `X-Forwarded-For` header does not affect the limit. With `1`, clients behind the proxy are told apart.
  - Verified by: test `tests/login-limit.test.ts`: "ignores a forged X-Forwarded-For header by default", "tells clients behind one trusted proxy apart".
- [x] Tests cover this behaviour over HTTP and fake the date instead of waiting.
  - Verified by: `tests/login-limit.test.ts` (HTTP requests, `vi.useFakeTimers` for the date).
- [x] The README describes the limit and `TRUST_PROXY`, including the risk of leaving it at `0` behind a proxy.
  - Verified by: file `README.md`: sections Configuration, Login attempt limit.
