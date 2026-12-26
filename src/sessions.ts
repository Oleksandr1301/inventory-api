import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lte } from "drizzle-orm";
import type { Db } from "./db/client.js";
import { employees, sessions } from "./db/schema.js";

export const sessionCookieName = "session";
export const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Creates a session and returns its token, which cannot be recovered later. In the same
 * transaction, deletes the session it replaces, if any, and everyone's expired sessions.
 */
export function createSession(db: Db, employeeId: number, replacedToken?: string): string {
  const token = randomBytes(32).toString("base64url");
  const createdAt = new Date();
  db.transaction((tx) => {
    tx.delete(sessions).where(lte(sessions.expiresAt, createdAt)).run();
    if (replacedToken) {
      tx.delete(sessions).where(eq(sessions.tokenHash, hashToken(replacedToken))).run();
    }
    tx.insert(sessions)
      .values({
        tokenHash: hashToken(token),
        employeeId,
        createdAt,
        expiresAt: new Date(createdAt.getTime() + sessionLifetimeMs),
      })
      .run();
  });
  return token;
}

/** Returns the unexpired session with this token and its employee, or undefined if there is none. */
export function findSession(db: Db, token: string) {
  return db
    .select({
      session: sessions,
      employee: { id: employees.id, username: employees.username, name: employees.name },
    })
    .from(sessions)
    .innerJoin(employees, eq(sessions.employeeId, employees.id))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .get();
}

export type SessionWithEmployee = NonNullable<ReturnType<typeof findSession>>;

export function deleteSession(db: Db, tokenHash: string): void {
  db.delete(sessions).where(eq(sessions.tokenHash, tokenHash)).run();
}
