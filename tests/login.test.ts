import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import { createEmployee } from "../src/employees.js";
import { createTestDb } from "./test-db.js";

const password = "correct horse battery";

function logIn(app: ReturnType<typeof createApp>) {
  return request(app).post("/auth/login").send({ username: "olena.k", password });
}

function sessionCookie(response: request.Response): string {
  const cookies = response.headers["set-cookie"] as unknown as string[] | undefined;
  expect(cookies).toHaveLength(1);
  return cookies![0];
}

describe("POST /auth/login", () => {
  let db: Db;
  let cleanUp: () => void;

  beforeEach(async () => {
    ({ db, cleanUp } = createTestDb());
    await createEmployee(db, { username: "Olena.K", name: "Olena Koval", password });
  });

  afterEach(() => cleanUp());

  it("returns the employee, ignoring username case", async () => {
    const response = await request(createApp(db))
      .post("/auth/login")
      .send({ username: "oLENA.k", password });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: expect.any(Number),
      username: "olena.k",
      name: "Olena Koval",
    });
  });

  it.each([
    ["a wrong password", { username: "olena.k", password: "wrong horse battery" }],
    ["an unknown username", { username: "nobody", password }],
    ["a username that breaks the rules", { username: "olena k!", password }],
    // The Kelvin sign lowercases to an ASCII "k".
    ["a username with a non-ASCII lookalike", { username: "olena.\u212A", password }],
    ["a password that breaks the rules", { username: "olena.k", password: "" }],
  ])("returns the same 401 for %s", async (_case, credentials) => {
    const response = await request(createApp(db)).post("/auth/login").send(credentials);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: "invalid_credentials" });
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it.each([
    ["malformed JSON", '{"username":'],
    ["a missing password", '{"username":"olena.k"}'],
    ["a missing username", '{"password":"correct horse battery"}'],
    ["a non-string username", '{"username":1,"password":"correct horse battery"}'],
    ["a non-string password", '{"username":"olena.k","password":["correct horse battery"]}'],
    ["a JSON array", "[]"],
    ["an empty body", ""],
  ])("returns 400 for %s", async (_case, body) => {
    const response = await request(createApp(db))
      .post("/auth/login")
      .set("Content-Type", "application/json")
      .send(body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: "invalid_request" });
  });

  it("returns 400 for a body that is not JSON", async () => {
    const response = await request(createApp(db))
      .post("/auth/login")
      .type("form")
      .send({ username: "olena.k", password });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: "invalid_request" });
  });

  it("returns 500 without details when something unexpected fails", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    onTestFinished(() => consoleError.mockRestore());
    db.$client.close();

    const response = await logIn(createApp(db));

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: "internal_error" });
  });

  it("sets a secure session cookie for seven days", async () => {
    const response = await logIn(createApp(db));

    const attributes = sessionCookie(response).split("; ");
    expect(attributes[0]).toMatch(/^session=[\w-]{43}$/); // 256 bits in base64url
    expect(attributes).toEqual(
      expect.arrayContaining(["Max-Age=604800", "Path=/", "HttpOnly", "Secure", "SameSite=Lax"]),
    );
    expect(attributes.some((attribute) => attribute.startsWith("Domain"))).toBe(false);
  });

  it("omits Secure when the secure cookie is turned off", async () => {
    const response = await logIn(createApp(db, { cookieSecure: false }));

    const attributes = sessionCookie(response).split("; ");
    expect(attributes).not.toContain("Secure");
    expect(attributes).toEqual(expect.arrayContaining(["HttpOnly", "SameSite=Lax"]));
  });

  it("starts a separate session on every login", async () => {
    const app = createApp(db);

    const [first, second] = [await logIn(app), await logIn(app)];

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(sessionCookie(first)).not.toBe(sessionCookie(second));
  });
});
