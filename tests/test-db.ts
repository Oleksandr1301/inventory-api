import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { createDb } from "../src/db/client.js";

/** Creates a temporary database prepared with the real migrations. */
export function createTestDb() {
  const dir = mkdtempSync(join(tmpdir(), "inventory-api-"));
  const db = createDb(join(dir, "test.db"));
  migrate(db, { migrationsFolder: "drizzle" });

  return {
    db,
    cleanUp() {
      db.$client.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
