import express from "express";
import type { Db } from "./db/client.js";
import { healthRouter } from "./routes/health.js";

export function createApp(db: Db) {
  const app = express();
  app.use(healthRouter(db));
  return app;
}
