import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import { createEmployee } from "../src/employees.js";
import { createTestDb } from "./test-db.js";

const credentials = { username: "olena.k", password: "correct horse battery" };

describe("ending sessions", () => {
  let db: Db;
  let cleanUp: () => void;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    ({ db, cleanUp } = createTestDb());
    await createEmployee(db, { ...credentials, name: "Olena Koval" });
    app = createApp(db);
  });

  afterEach(() => cleanUp());

  /** Logs in, optionally with a Cookie header, and returns the value for the next one. */
  async function logIn(cookie = ""): Promise<string> {
    const response = await request(app)
      .post("/auth/login")
      .set("Cookie", cookie)
      .send(credentials);
    expect(response.status).toBe(200);
    return response.headers["set-cookie"][0].split(";")[0];
  }

  async function statusOfMe(cookie: string): Promise<number> {
    return (await request(app).get("/auth/me").set("Cookie", cookie)).status;
  }

  describe("POST /auth/logout", () => {
    it("ends the current session and keeps the employee's other sessions", async () => {
      const current = await logIn();
      const other = await logIn();

      const response = await request(app).post("/auth/logout").set("Cookie", current);

      expect(response.status).toBe(204);
      expect(await statusOfMe(current)).toBe(401);
      expect(await statusOfMe(other)).toBe(200);
    });

    it.each([
      ["with Secure", true],
      ["without Secure", false],
    ])("clears the cookie using its original attributes, %s", async (_case, cookieSecure) => {
      app = createApp(db, { cookieSecure });
      const cookie = await logIn();

      const response = await request(app).post("/auth/logout").set("Cookie", cookie);

      expect(response.headers["set-cookie"]).toHaveLength(1);
      const attributes = response.headers["set-cookie"][0].split("; ");
      expect(attributes).toEqual(
        expect.arrayContaining([
          "session=",
          "Path=/",
          "HttpOnly",
          "SameSite=Lax",
          "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
        ]),
      );
      expect(attributes.includes("Secure")).toBe(cookieSecure);
    });

    it("returns 401 without a valid session", async () => {
      const ended = await logIn();
      await request(app).post("/auth/logout").set("Cookie", ended);

      for (const cookie of ["", ended]) {
        const response = await request(app).post("/auth/logout").set("Cookie", cookie);

        expect(response.status).toBe(401);
        expect(response.body).toEqual({ error: "unauthenticated" });
      }
    });
  });

  describe("POST /auth/login with the cookie of an existing session", () => {
    it("replaces that session and keeps the employee's other sessions", async () => {
      const old = await logIn();
      const other = await logIn();

      const replacement = await logIn(old);

      expect(await statusOfMe(old)).toBe(401);
      expect(await statusOfMe(replacement)).toBe(200);
      expect(await statusOfMe(other)).toBe(200);
    });

    it("keeps that session when login fails", async () => {
      const cookie = await logIn();

      const response = await request(app)
        .post("/auth/login")
        .set("Cookie", cookie)
        .send({ ...credentials, password: "wrong horse battery" });

      expect(response.status).toBe(401);
      expect(await statusOfMe(cookie)).toBe(200);
    });
  });
});
