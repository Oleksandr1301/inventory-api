import { eq } from "drizzle-orm";
import type { Db } from "./db/client.js";
import { employees } from "./db/schema.js";
import { hashPassword, verifyPassword } from "./passwords.js";

type EmployeeErrorCode = "invalid_username" | "invalid_name" | "invalid_password" | "username_taken";

/** An employee management operation was refused. The message is meant for the administrator. */
export class EmployeeError extends Error {
  constructor(
    readonly code: EmployeeErrorCode,
    message: string,
  ) {
    super(message);
  }
}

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
    .returning({ id: employees.id, username: employees.username, name: employees.name })
    .get();
  if (!employee) {
    throw new EmployeeError("username_taken", `The username "${username}" is already taken.`);
  }
  return employee;
}

/** Returns the employee with these credentials, or undefined without saying what was wrong. */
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
  return (await verifyPassword(password, employee.passwordHash)) ? employee : undefined;
}
