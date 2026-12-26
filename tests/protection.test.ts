import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import { createEmployee } from "../src/employees.js";
import { createTestDb } from "./test-db.js";

const credentials = { username: "olena.k", password: "correct horse battery" };

/** Logs in and returns the value for the Cookie header. */
async function logIn(app: ReturnType<typeof createApp>): Promise<string> {
  const response = await request(app).post("/auth/login").send(credentials);
  expect(response.status).toBe(200);
  return response.headers["set-cookie"][0].split(";")[0];
}

describe("protection by default", () => {
  let db: Db;
  let cleanUp: () => void;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    ({ db, cleanUp } = createTestDb());
    await createEmployee(db, { ...credentials, name: "Olena Koval" });
    app = createApp(db);
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanUp();
  });

  it("returns 401 for an unknown path without a session", async () => {
    const response = await request(app).get("/no-such-path");

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: "unauthenticated" });
  });

  it.each([
    ["no cookie", undefined],
    ["an unrelated cookie", "theme=dark"],
    ["an empty session cookie", "session="],
    ["an unknown token", `session=${"A".repeat(43)}`],
  ])("returns 401 from GET /auth/me with %s", async (_case, cookie) => {
    const pending = request(app).get("/auth/me");
    if (cookie !== undefined) pending.set("Cookie", cookie);
    const response = await pending;

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: "unauthenticated" });
  });

  it("returns 401, not 400, for a malformed body without a session", async () => {
    const response = await request(app)
      .post("/no-such-path")
      .set("Content-Type", "application/json")
      .send('{"username":');

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: "unauthenticated" });
  });

  it("finds the session among other cookies", async () => {
    const cookie = await logIn(app);

    const response = await request(app)
      .get("/auth/me")
      .set("Cookie", `old_session=x; ${cookie}; theme=dark`);

    expect(response.status).toBe(200);
  });

  it("returns the current employee from GET /auth/me", async () => {
    const cookie = await logIn(app);

    const response = await request(app).get("/auth/me").set("Cookie", cookie);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: expect.any(Number),
      username: "olena.k",
      name: "Olena Koval",
    });
  });

  it("returns 404 for an unknown path with a session", async () => {
    const cookie = await logIn(app);

    const response = await request(app).get("/no-such-path").set("Cookie", cookie);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: "not_found" });
  });

  it("ends a session exactly seven days after login, even if it was used", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-02T09:00:00.000Z") });
    const cookie = await logIn(app);
    const me = () => request(app).get("/auth/me").set("Cookie", cookie);

    vi.setSystemTime(new Date("2026-03-06T09:00:00.000Z"));
    expect((await me()).status).toBe(200);
    vi.setSystemTime(new Date("2026-03-09T08:59:59.999Z"));
    expect((await me()).status).toBe(200);

    vi.setSystemTime(new Date("2026-03-09T09:00:00.000Z"));
    const response = await me();
    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: "unauthenticated" });
  });
});
