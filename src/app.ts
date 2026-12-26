import express from "express";
import type { Db } from "./db/client.js";
import { errorHandler } from "./errors.js";
import { loginRouter } from "./routes/auth.js";
import { healthRouter } from "./routes/health.js";

export interface AppSettings {
  /** Whether browsers may send the session cookie only over HTTPS. */
  cookieSecure?: boolean;
}

export function createApp(db: Db, { cookieSecure = true }: AppSettings = {}) {
  const app = express();
  app.use(healthRouter(db));
  app.use(loginRouter(db, { cookieSecure }));
  app.use(errorHandler);
  return app;
}
