import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createDb, type Db } from "../src/db/client.js";

describe("GET /health", () => {
  let dir: string;
  let db: Db;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "inventory-api-"));
    db = createDb(join(dir, "test.db"));
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("responds 200 when the server and database work", async () => {
    const response = await request(createApp(db)).get("/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });

  it("responds 503 when the database is unavailable", async () => {
    db.$client.close();

    const response = await request(createApp(db)).get("/health");

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: "error" });
  });
});
