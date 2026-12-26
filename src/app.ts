import express from "express";
import { requireSession } from "./authentication.js";
import type { Db } from "./db/client.js";
import { errorHandler, notFoundHandler } from "./errors.js";
import { currentEmployeeRouter, loginRouter, logoutRouter } from "./routes/auth.js";
import { healthRouter } from "./routes/health.js";
import { movementsRouter } from "./routes/movements.js";
import { productsRouter } from "./routes/products.js";

export interface AppSettings {
  /** Whether browsers may send the session cookie only over HTTPS. */
  cookieSecure?: boolean;
  /** How many trusted reverse proxies are in front of the app. Determines the client IP. */
  trustProxy?: number;
}

export function createApp(db: Db, { cookieSecure = true, trustProxy = 0 }: AppSettings = {}) {
  const app = express();
  app.set("trust proxy", trustProxy);

  // Public routes. Everything after the guard requires a session.
  app.use(healthRouter(db));
  app.use(loginRouter(db, { cookieSecure }));

  app.use(requireSession(db));

  app.use(currentEmployeeRouter());
  app.use(logoutRouter(db, { cookieSecure }));
  app.use(productsRouter(db));
  app.use(movementsRouter(db));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
