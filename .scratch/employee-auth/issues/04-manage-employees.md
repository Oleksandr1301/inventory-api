# 04: Reset passwords and deactivate employees

**What to build:** An administrator can set a new password for an employee, deactivate an employee who left, and activate one who returns. A reset or deactivation ends the employee's access immediately. See `../spec.md` and ADR-0001.

**Blocked by:** 02 (Protect every endpoint by default).

**Status:** ready-for-agent

- [ ] `npm run employee:set-password` reads the new password from the hidden, confirmed prompt and applies the same password rules as creation.
- [ ] After a reset the old password no longer works, the new one does, and all earlier sessions get `401`.
- [ ] `npm run employee:deactivate` ends all of the employee's sessions and prevents login. The employee's record is kept and the username stays taken.
- [ ] Login by a deactivated employee returns the same `401 invalid_credentials` as a wrong password and computes an equivalent password hash.
- [ ] `npm run employee:activate` restores login with the existing password and does not restore old sessions.
- [ ] Setting a password and deactivating each change the employee and delete the sessions in one transaction.
- [ ] The guard rejects sessions of a deactivated employee.
- [ ] Login does not create a session if the employee was deactivated or their password changed while the password was being verified. The check happens in the same transaction that creates the session.
- [ ] An unknown username produces a clear message and a non-zero exit code in all three commands.
- [ ] The commands are thin wrappers around employee management operations that take the database. Tests call those operations and observe the effects over HTTP.
- [ ] The README describes the three commands.
