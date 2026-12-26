import express, { Router } from "express";
import type { Db } from "../db/client.js";
import { verifyCredentials } from "../employees.js";
import { createSession, sessionCookieName, sessionLifetimeMs } from "../sessions.js";

export function loginRouter(db: Db, { cookieSecure }: { cookieSecure: boolean }) {
  const router = Router();

  router.post("/auth/login", express.json(), async (req, res) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== "string" || typeof password !== "string") {
      res.status(400).json({ error: "invalid_request" });
      return;
    }

    const employee = await verifyCredentials(db, username, password);
    if (!employee) {
      res.status(401).json({ error: "invalid_credentials" });
      return;
    }

    res.cookie(sessionCookieName, createSession(db, employee.id), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: sessionLifetimeMs,
      secure: cookieSecure,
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
