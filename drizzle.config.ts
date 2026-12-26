import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { defineConfig } from "drizzle-kit";
import { config } from "./src/config.js";

// drizzle-kit does not create the database directory itself.
mkdirSync(dirname(config.databasePath), { recursive: true });

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: config.databasePath },
});
