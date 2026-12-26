import { existsSync } from "node:fs";

// Variables already set in the environment take precedence over .env.
if (existsSync(".env")) process.loadEnvFile(".env");

export const config = {
  port: Number(process.env.PORT || 3000),
  databasePath: process.env.DATABASE_PATH || "./data/inventory.db",
};
