import { createHash, randomBytes } from "node:crypto";
import type { Db } from "./db/client.js";
import { sessions } from "./db/schema.js";

export const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Creates a session and returns its token, which cannot be recovered later. */
export function createSession(db: Db, employeeId: number): string {
  const token = randomBytes(32).toString("base64url");
  const createdAt = new Date();
  db.insert(sessions)
    .values({
      tokenHash: hashToken(token),
      employeeId,
      createdAt,
      expiresAt: new Date(createdAt.getTime() + sessionLifetimeMs),
    })
    .run();
  return token;
}
