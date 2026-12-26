import type { Request, RequestHandler } from "express";
import type { Db } from "./db/client.js";
import { findSession, sessionCookieName, type SessionWithEmployee } from "./sessions.js";

declare global {
  namespace Express {
    /** Set by the guard, so only routes registered after it may read these. */
    interface Request {
      employee: SessionWithEmployee["employee"];
      session: SessionWithEmployee["session"];
    }
  }
}

function readCookie(header: string | undefined, name: string): string | undefined {
  const prefix = `${name}=`;
  return header
    ?.split(";")
    .map((pair) => pair.trim())
    .find((pair) => pair.startsWith(prefix))
    ?.slice(prefix.length);
}

/** Returns the token from the session cookie. It may be unknown or expired. */
export function readSessionToken(req: Request): string | undefined {
  return readCookie(req.headers.cookie, sessionCookieName);
}

/** The global guard: every route registered after it requires a valid session. */
export function requireSession(db: Db): RequestHandler {
  return (req, res, next) => {
    const token = readSessionToken(req);
    const found = token ? findSession(db, token) : undefined;
    if (!found) {
      res.status(401).json({ error: "unauthenticated" });
      return;
    }
    req.employee = found.employee;
    req.session = found.session;
    next();
  };
}
