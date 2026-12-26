import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema.js";

export function createDb(path: string) {
  mkdirSync(dirname(path), { recursive: true });
  return drizzle(new Database(path), { schema });
}

export type Db = ReturnType<typeof createDb>;
