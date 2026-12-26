import { eq, sql } from "drizzle-orm";
import type { SQLiteUpdateSetSource } from "drizzle-orm/sqlite-core";
import type { Db } from "./db/client.js";
import { employees, sessions } from "./db/schema.js";
import { hashPassword, verifyPassword } from "./passwords.js";

type EmployeeErrorCode =
  | "invalid_username"
  | "invalid_name"
  | "invalid_password"
  | "username_taken"
  | "employee_not_found";

/** An employee management operation was refused. The message is meant for the administrator. */
export class EmployeeError extends Error {
  constructor(
    readonly code: EmployeeErrorCode,
    message: string,
  ) {
    super(message);
  }
}

/** What the management operations return: everything except the password hash and timestamps. */
const publicColumns = { id: employees.id, username: employees.username, name: employees.name };

/** Returns the stored form of a username, or undefined if it breaks the rules. */
function normalizeUsername(username: string): string | undefined {
  // Validate before lowercasing: some non-ASCII letters lowercase to ASCII ones.
  return /^[A-Za-z0-9._-]{3,32}$/.test(username) ? username.toLowerCase() : undefined;
}

function validatePassword(password: string): void {
  // Count code points, so a simple emoji is one character.
  const { length } = [...password];
  if (length < 12 || length > 128) {
    throw new EmployeeError("invalid_password", "The password must be 12-128 characters long.");
  }
}

/** Creates an employee. Throws an EmployeeError if the input is refused. */
export async function createEmployee(
  db: Db,
  input: { username: string; name: string; password: string },
) {
  const username = normalizeUsername(input.username);
  if (username === undefined) {
    throw new EmployeeError(
      "invalid_username",
      "The username must be 3-32 characters: ASCII letters, digits, '.', '_' or '-'.",
    );
  }
  const name = input.name.trim();
  if (!name) throw new EmployeeError("invalid_name", "The name must not be blank.");
  validatePassword(input.password);

  const passwordHash = await hashPassword(input.password);
  const employee = db
    .insert(employees)
    .values({ username, name, passwordHash, createdAt: new Date() })
    .onConflictDoNothing({ target: employees.username })
    .returning(publicColumns)
    .get();
  if (!employee) {
    throw new EmployeeError("username_taken", `The username "${username}" is already taken.`);
  }
  return employee;
}

/** Changes an employee. Throws an EmployeeError if there is no employee with this username. */
function updateEmployee(
  db: Pick<Db, "update">,
  username: string,
  change: SQLiteUpdateSetSource<typeof employees>,
) {
  const normalized = normalizeUsername(username);
  const employee =
    normalized === undefined
      ? undefined
      : db
          .update(employees)
          .set(change)
          .where(eq(employees.username, normalized))
          .returning(publicColumns)
          .get();
  if (!employee) {
    throw new EmployeeError(
      "employee_not_found",
      `There is no employee with the username "${username}".`,
    );
  }
  return employee;
}

/** Changes an employee and ends all of their sessions, in one transaction. */
function updateEmployeeAndEndSessions(
  db: Db,
  username: string,
  change: SQLiteUpdateSetSource<typeof employees>,
) {
  return db.transaction((tx) => {
    const employee = updateEmployee(tx, username, change);
    tx.delete(sessions).where(eq(sessions.employeeId, employee.id)).run();
    return employee;
  });
}

/** Sets a new password and ends all of the employee's sessions. Does not activate the employee. */
export async function setPassword(db: Db, username: string, password: string) {
  validatePassword(password);
  const passwordHash = await hashPassword(password);
  return updateEmployeeAndEndSessions(db, username, { passwordHash });
}

/**
 * Ends all of the employee's sessions and prevents login until they are activated. Their record
 * and username are kept. Deactivating them again keeps the original deactivation time.
 */
export function deactivateEmployee(db: Db, username: string) {
  return updateEmployeeAndEndSessions(db, username, {
    deactivatedAt: sql`coalesce(${employees.deactivatedAt}, ${Date.now()})`,
  });
}

/** Restores login with the existing password. Sessions ended by deactivation stay ended. */
export function activateEmployee(db: Db, username: string) {
  return updateEmployee(db, username, { deactivatedAt: null });
}

/** Returns the active employee with these credentials, or undefined without saying what was wrong. */
export async function verifyCredentials(db: Db, username: string, password: string) {
  const normalized = normalizeUsername(username);
  const employee =
    normalized === undefined
      ? undefined
      : db.select().from(employees).where(eq(employees.username, normalized)).get();

  if (!employee) {
    // Do the same work as for a known username, so response time does not reveal the cause.
    await hashPassword(password);
    return undefined;
  }
  // Check the password of a deactivated employee too, for the same reason.
  const matches = await verifyPassword(password, employee.passwordHash);
  return matches && employee.deactivatedAt === null ? employee : undefined;
}
