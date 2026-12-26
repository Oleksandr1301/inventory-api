import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, lte } from "drizzle-orm";
import type { Db } from "./db/client.js";
import { employees, sessions } from "./db/schema.js";

export const sessionCookieName = "session";
export const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Creates a session for an employee whose password was just verified, and returns its token,
 * which cannot be recovered later. In the same transaction, deletes the session it replaces, if
 * any, and everyone's expired sessions.
 *
 * Verifying a password takes time. Returns undefined, changing nothing, if the employee was
 * deactivated or their password changed since `verified` was read.
 */
export function createSession(
  db: Db,
  verified: Pick<typeof employees.$inferSelect, "id" | "passwordHash">,
  replacedToken?: string,
): string | undefined {
  return db.transaction(
    (tx) => {
      const unchanged = tx
        .select({ id: employees.id })
        .from(employees)
        .where(
          and(
            eq(employees.id, verified.id),
            eq(employees.passwordHash, verified.passwordHash),
            isNull(employees.deactivatedAt),
          ),
        )
        .get();
      if (!unchanged) return undefined;

      const token = randomBytes(32).toString("base64url");
      const createdAt = new Date();
      tx.delete(sessions).where(lte(sessions.expiresAt, createdAt)).run();
      if (replacedToken) {
        tx.delete(sessions).where(eq(sessions.tokenHash, hashToken(replacedToken))).run();
      }
      tx.insert(sessions)
        .values({
          tokenHash: hashToken(token),
          employeeId: verified.id,
          createdAt,
          expiresAt: new Date(createdAt.getTime() + sessionLifetimeMs),
        })
        .run();
      return token;
    },
    // Lock before reading: a command in another process may be changing the employee, and SQLite
    // does not wait for a lock when a transaction that has already read starts to write.
    { behavior: "immediate" },
  );
}

/** Returns the unexpired session with this token and its active employee, or undefined. */
export function findSession(db: Db, token: string) {
  return db
    .select({
      session: sessions,
      employee: { id: employees.id, username: employees.username, name: employees.name },
    })
    .from(sessions)
    .innerJoin(employees, eq(sessions.employeeId, employees.id))
    .where(
      and(
        eq(sessions.tokenHash, hashToken(token)),
        gt(sessions.expiresAt, new Date()),
        isNull(employees.deactivatedAt),
      ),
    )
    .get();
}

export type SessionWithEmployee = NonNullable<ReturnType<typeof findSession>>;

export function deleteSession(db: Db, tokenHash: string): void {
  db.delete(sessions).where(eq(sessions.tokenHash, tokenHash)).run();
}
