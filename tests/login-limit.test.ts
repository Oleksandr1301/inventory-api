import { scrypt } from "node:crypto";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import { createEmployee } from "../src/employees.js";
import { createTestDb } from "./test-db.js";

// Keeps the real implementation, but lets a test see whether a password was checked.
vi.mock("node:crypto", { spy: true });

const username = "olena.k";
const password = "correct horse battery";
const wrongPassword = "wrong horse battery";

type App = ReturnType<typeof createApp>;

function logIn(app: App, credentials: object = {}, forwardedFor?: string) {
  const login = request(app).post("/auth/login");
  if (forwardedFor) login.set("X-Forwarded-For", forwardedFor);
  return login.send({ username, password, ...credentials });
}

async function failLogins(app: App, count: number, credentials: object = {}, forwardedFor?: string) {
  for (let i = 0; i < count; i++) {
    const response = await logIn(app, { password: wrongPassword, ...credentials }, forwardedFor);
    expect(response.status).toBe(401);
  }
}

describe("login attempt limit", () => {
  let db: Db;
  let cleanUp: () => void;
  let app: App;

  beforeEach(async () => {
    ({ db, cleanUp } = createTestDb());
    await createEmployee(db, { username, name: "Olena Koval", password });
    app = createApp(db);
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanUp();
  });

  it("refuses the sixth attempt without checking the password", async () => {
    await failLogins(app, 5);
    vi.mocked(scrypt).mockClear();

    const response = await logIn(app);

    expect(response.status).toBe(429);
    expect(response.body).toEqual({ error: "too_many_attempts" });
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(scrypt).not.toHaveBeenCalled();
  });

  it("allows login again 15 minutes after the first failure, despite refused attempts", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-02T09:00:00.000Z") });
    await failLogins(app, 1);
    vi.setSystemTime(new Date("2026-03-02T09:10:00.000Z"));
    await failLogins(app, 4);

    vi.setSystemTime(new Date("2026-03-02T09:14:59.999Z"));
    expect((await logIn(app)).status).toBe(429);

    vi.setSystemTime(new Date("2026-03-02T09:15:00.000Z"));
    expect((await logIn(app)).status).toBe(200);
  });

  it("allows five more failures in a new window", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-02T09:00:00.000Z") });
    await failLogins(app, 5);

    vi.setSystemTime(new Date("2026-03-02T09:15:00.000Z"));
    await failLogins(app, 5);
    vi.setSystemTime(new Date("2026-03-02T09:29:59.999Z"));
    expect((await logIn(app)).status).toBe(429);
  });

  it("clears the counter on a successful login", async () => {
    await failLogins(app, 4);
    expect((await logIn(app)).status).toBe(200);

    await failLogins(app, 5);
    expect((await logIn(app)).status).toBe(429);
  });

  it("checks at most five passwords when attempts arrive in parallel", async () => {
    vi.mocked(scrypt).mockClear();

    const responses = await Promise.all(
      Array.from({ length: 12 }, () => logIn(app, { password: wrongPassword })),
    );

    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([...Array(5).fill(401), ...Array(7).fill(429)]);
    expect(scrypt).toHaveBeenCalledTimes(5);
  });

  it("does not count attempts that fail unexpectedly", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    onTestFinished(() => consoleError.mockRestore());
    const unexpected = () => {
      throw new Error("scrypt failed");
    };
    for (let i = 0; i < 5; i++) {
      vi.mocked(scrypt).mockImplementationOnce(unexpected);
      expect((await logIn(app)).status).toBe(500);
    }

    expect((await logIn(app)).status).toBe(200);
  });

  it("shares the counter between usernames that differ only in letter case", async () => {
    await failLogins(app, 3);
    await failLogins(app, 2, { username: "OLENA.K" });

    expect((await logIn(app, { username: "Olena.K" })).status).toBe(429);
  });

  it("counts different usernames separately", async () => {
    await createEmployee(db, { username: "taras", name: "Taras Bondar", password });
    await failLogins(app, 5);

    expect((await logIn(app, { username: "taras" })).status).toBe(200);
  });

  it.each([
    ["unknown", "nobody"],
    ["rule-breaking", "olena k!"],
  ])("counts attempts with an %s username", async (_case, unknown) => {
    await failLogins(app, 5, { username: unknown });

    const response = await logIn(app, { username: unknown });

    expect(response.status).toBe(429);
    expect(response.body).toEqual({ error: "too_many_attempts" });
  });

  it("does not count invalid requests", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await logIn(app, { password: 1 })).status).toBe(400);
    }

    expect((await logIn(app)).status).toBe(200);
  });

  it("counts separately in each app", async () => {
    await failLogins(app, 5);

    expect((await logIn(createApp(db))).status).toBe(200);
  });

  it("ignores a forged X-Forwarded-For header by default", async () => {
    for (let i = 1; i <= 5; i++) await failLogins(app, 1, {}, `203.0.113.${i}`);

    expect((await logIn(app, {}, "203.0.113.6")).status).toBe(429);
  });

  it("tells clients behind one trusted proxy apart", async () => {
    app = createApp(db, { trustProxy: 1 });
    await failLogins(app, 5, {}, "203.0.113.1");

    expect((await logIn(app, {}, "203.0.113.1")).status).toBe(429);
    expect((await logIn(app, {}, "203.0.113.2")).status).toBe(200);
  });

  it("ignores addresses that a client forges in front of the trusted proxy's own", async () => {
    app = createApp(db, { trustProxy: 1 });
    for (let i = 1; i <= 5; i++) await failLogins(app, 1, {}, `198.51.100.${i}, 203.0.113.1`);

    expect((await logIn(app, {}, "198.51.100.6, 203.0.113.1")).status).toBe(429);
  });
});
