import express, { Router, type CookieOptions } from "express";
import { readSessionToken } from "../authentication.js";
import type { Db } from "../db/client.js";
import { verifyCredentials } from "../employees.js";
import { createSession, deleteSession, sessionCookieName, sessionLifetimeMs } from "../sessions.js";

interface CookieSettings {
  cookieSecure: boolean;
}

/** Browsers clear a cookie reliably only when these match the ones it was set with. */
function sessionCookieAttributes({ cookieSecure }: CookieSettings): CookieOptions {
  return { httpOnly: true, sameSite: "lax", path: "/", secure: cookieSecure };
}

export function loginRouter(db: Db, settings: CookieSettings) {
  const router = Router();

  router.post("/auth/login", express.json(), async (req, res) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== "string" || typeof password !== "string") {
      res.status(400).json({ error: "invalid_request" });
      return;
    }

    const employee = await verifyCredentials(db, username, password);
    const token = employee && createSession(db, employee, readSessionToken(req));
    if (!token) {
      res.status(401).json({ error: "invalid_credentials" });
      return;
    }

    res.cookie(sessionCookieName, token, {
      ...sessionCookieAttributes(settings),
      maxAge: sessionLifetimeMs,
    });
    res.json({ id: employee.id, username: employee.username, name: employee.name });
  });

  return router;
}

/** Register it after the guard. */
export function currentEmployeeRouter() {
  const router = Router();

  router.get("/auth/me", (req, res) => {
    const { id, username, name } = req.employee;
    res.json({ id, username, name });
  });

  return router;
}

/** Register it after the guard. */
export function logoutRouter(db: Db, settings: CookieSettings) {
  const router = Router();

  router.post("/auth/logout", (req, res) => {
    deleteSession(db, req.session.tokenHash);
    res.clearCookie(sessionCookieName, sessionCookieAttributes(settings));
    res.status(204).end();
  });

  return router;
}
