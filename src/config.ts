import { existsSync } from "node:fs";

// Variables already set in the environment take precedence over .env.
if (existsSync(".env")) process.loadEnvFile(".env");

function readBoolean(name: string, defaultValue: boolean): boolean {
  const value = process.env[name];
  if (!value) return defaultValue;
  if (value === "true") return true;
  if (value === "false") return false;
  throw new Error(`${name} must be "true" or "false", got "${value}"`);
}

function readCount(name: string, defaultValue: number): number {
  const value = process.env[name];
  if (!value) return defaultValue;
  if (/^\d+$/.test(value)) return Number(value);
  throw new Error(`${name} must be a non-negative integer, got "${value}"`);
}

export const config = {
  port: Number(process.env.PORT || 3000),
  databasePath: process.env.DATABASE_PATH || "./data/inventory.db",
  cookieSecure: readBoolean("COOKIE_SECURE", true),
  trustProxy: readCount("TRUST_PROXY", 0),
};
