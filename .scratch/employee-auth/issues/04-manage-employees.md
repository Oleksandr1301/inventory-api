# 04: Reset passwords and deactivate employees

**What to build:** An administrator can set a new password for an employee, deactivate an employee who left, and activate one who returns. A reset or deactivation ends the employee's access immediately. See `../spec.md` and ADR-0001.

**Blocked by:** 02 (Protect every endpoint by default).

**Status:** done

- [x] `npm run employee:set-password` reads the new password from the hidden, confirmed prompt and applies the same password rules as creation.
  - Verified by: files `src/commands/employee-set-password.ts`, `src/commands/prompt.ts`, `src/employees.ts` (`validatePassword`); manual run on a temporary database: `npm run employee:set-password` in a pseudo-terminal did not echo the password and refused a mismatched and a short one; test `tests/manage-employees.test.ts`: "refuses a password of … characters and changes nothing".
- [x] After a reset the old password no longer works, the new one does, and all earlier sessions get `401`.
  - Verified by: test `tests/manage-employees.test.ts`: "replaces the password, ignoring username case", "ends all sessions of that employee only".
- [x] `npm run employee:deactivate` ends all of the employee's sessions and prevents login. The employee's record is kept and the username stays taken.
  - Verified by: test `tests/manage-employees.test.ts`: "ends all sessions of that employee only", "makes login fail exactly like a wrong password", "keeps the username taken"; file `src/employees.ts` (sets `deactivatedAt`, deletes no employee).
- [x] Login by a deactivated employee returns the same `401 invalid_credentials` as a wrong password and computes an equivalent password hash.
  - Verified by: test `tests/manage-employees.test.ts`: "makes login fail exactly like a wrong password"; file `src/employees.ts` (`verifyCredentials` checks the password of a deactivated employee too).
- [x] `npm run employee:activate` restores login with the existing password and does not restore old sessions.
  - Verified by: test `tests/manage-employees.test.ts`: "restores login with the existing password, but not old sessions".
- [x] Setting a password and deactivating each change the employee and delete the sessions in one transaction.
  - Verified by: file `src/employees.ts` (`updateEmployeeAndEndSessions`).
- [x] The guard rejects sessions of a deactivated employee.
  - Verified by: test `tests/manage-employees.test.ts`: "rejects a session that outlived its employee's deactivation".
- [x] Login does not create a session if the employee was deactivated or their password changed while the password was being verified. The check happens in the same transaction that creates the session.
  - Verified by: test `tests/login-race.test.ts`: "does not start a session if the employee was …"; file `src/sessions.ts` (check inside the `createSession` transaction).
- [x] An unknown username produces a clear message and a non-zero exit code in all three commands.
  - Verified by: manual run on a temporary database: `employee:set-password`, `employee:deactivate` and `employee:activate` with `nobody` printed "There is no employee…" and exited 1.
- [x] The commands are thin wrappers around employee management operations that take the database. Tests call those operations and observe the effects over HTTP.
  - Verified by: files `src/commands/employee-*.ts`, `src/employees.ts`; test `tests/manage-employees.test.ts`.
- [x] The README describes the three commands.
  - Verified by: file `README.md`: section Employees.
