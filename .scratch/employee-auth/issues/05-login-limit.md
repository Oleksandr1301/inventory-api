# 05: Limit failed login attempts

**What to build:** After five failed logins for the same username from the same IP address, further attempts are refused until a 15-minute window ends, so passwords cannot be guessed at speed. See `../spec.md`.

**Blocked by:** 01 (Create an employee and log in).

**Status:** ready-for-agent

- [ ] After five failed attempts, the sixth for the same username and IP gets `429 too_many_attempts`, even with the correct password, and the password is not checked.
- [ ] The window starts at the first failure and lasts 15 minutes. Refused attempts do not extend it, and login works again once it ends.
- [ ] A successful login clears the counter.
- [ ] Usernames that differ only in letter case share a counter. Different usernames and different IPs do not.
- [ ] Unknown usernames count like existing ones; `invalid_request` responses do not count.
- [ ] Attempts in progress count, so parallel requests cannot get more than five password checks.
- [ ] Counters live in memory, separately for each app instance, and expired ones are discarded.
- [ ] `TRUST_PROXY` sets the number of trusted reverse proxies, `0` by default. An invalid value stops the server at startup.
- [ ] With `TRUST_PROXY=0`, a forged `X-Forwarded-For` header does not affect the limit. With `1`, clients behind the proxy are told apart.
- [ ] Tests cover this behaviour over HTTP and fake the date instead of waiting.
- [ ] The README describes the limit and `TRUST_PROXY`, including the risk of leaving it at `0` behind a proxy.
