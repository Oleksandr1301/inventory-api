import { eq } from "drizzle-orm";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import { employees } from "../src/db/schema.js";
import {
  activateEmployee,
  createEmployee,
  deactivateEmployee,
  setPassword,
} from "../src/employees.js";
import { createTestDb } from "./test-db.js";

const username = "olena.k";
const password = "correct horse battery";
const newPassword = "a brand new password";

describe("managing employees", () => {
  let db: Db;
  let cleanUp: () => void;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    ({ db, cleanUp } = createTestDb());
    await createEmployee(db, { username, name: "Olena Koval", password });
    await createEmployee(db, { username: "ivan", name: "Ivan Petrenko", password });
    app = createApp(db);
  });

  afterEach(() => cleanUp());

  function logIn(credentials: { username?: string; password?: string } = {}) {
    return request(app)
      .post("/auth/login")
      .send({ username, password, ...credentials });
  }

  /** Logs in and returns the value for the Cookie header. */
  async function startSession(loginUsername = username): Promise<string> {
    const response = await logIn({ username: loginUsername });
    expect(response.status).toBe(200);
    return response.headers["set-cookie"][0].split(";")[0];
  }

  async function statusOfMe(cookie: string): Promise<number> {
    return (await request(app).get("/auth/me").set("Cookie", cookie)).status;
  }

  describe("setPassword", () => {
    it("replaces the password, ignoring username case", async () => {
      await setPassword(db, "OLENA.K", newPassword);

      expect((await logIn()).status).toBe(401);
      expect((await logIn({ password: newPassword })).status).toBe(200);
    });

    it("ends all sessions of that employee only", async () => {
      const [first, second] = [await startSession(), await startSession()];
      const other = await startSession("ivan");

      await setPassword(db, username, newPassword);

      expect(await statusOfMe(first)).toBe(401);
      expect(await statusOfMe(second)).toBe(401);
      expect(await statusOfMe(other)).toBe(200);
    });

    it.each([11, 129])(
      "refuses a password of %i characters and changes nothing",
      async (length) => {
        const cookie = await startSession();

        await expect(setPassword(db, username, "a".repeat(length))).rejects.toMatchObject({
          code: "invalid_password",
        });

        expect(await statusOfMe(cookie)).toBe(200);
        expect((await logIn()).status).toBe(200);
      },
    );

    it.each(["nobody", "not a username"])("refuses the unknown username %j", async (unknown) => {
      await expect(setPassword(db, unknown, newPassword)).rejects.toMatchObject({
        code: "employee_not_found",
        message: `There is no employee with the username "${unknown}".`,
      });
    });
  });

  describe("deactivateEmployee", () => {
    it("ends all sessions of that employee only", async () => {
      const [first, second] = [await startSession(), await startSession()];
      const other = await startSession("ivan");

      deactivateEmployee(db, "OLENA.K");

      expect(await statusOfMe(first)).toBe(401);
      expect(await statusOfMe(second)).toBe(401);
      expect(await statusOfMe(other)).toBe(200);
    });

    it("makes login fail exactly like a wrong password", async () => {
      const wrongPassword = await logIn({ password: "wrong horse battery" });

      deactivateEmployee(db, username);
      const response = await logIn();

      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: "invalid_credentials" });
      expect(response.body).toEqual(wrongPassword.body);
      expect(response.headers["set-cookie"]).toBeUndefined();
    });

    it("keeps the username taken", async () => {
      deactivateEmployee(db, username);

      await expect(
        createEmployee(db, { username, name: "Other", password }),
      ).rejects.toMatchObject({ code: "username_taken" });
    });

    it("still allows a password reset, which does not restore login", async () => {
      deactivateEmployee(db, username);

      await setPassword(db, username, newPassword);

      expect((await logIn({ password: newPassword })).status).toBe(401);
    });

    it("refuses an unknown username", () => {
      expect(() => deactivateEmployee(db, "nobody")).toThrow(
        expect.objectContaining({ code: "employee_not_found" }),
      );
    });
  });

  describe("activateEmployee", () => {
    it("restores login with the existing password, but not old sessions", async () => {
      const old = await startSession();
      deactivateEmployee(db, username);

      activateEmployee(db, "OLENA.K");

      expect(await statusOfMe(old)).toBe(401);
      expect(await statusOfMe(await startSession())).toBe(200);
    });

    it("keeps the sessions of an employee who is already active", async () => {
      const cookie = await startSession();

      activateEmployee(db, username);

      expect(await statusOfMe(cookie)).toBe(200);
    });

    it("refuses an unknown username", () => {
      expect(() => activateEmployee(db, "nobody")).toThrow(
        expect.objectContaining({ code: "employee_not_found" }),
      );
    });
  });

  it("rejects a session that outlived its employee's deactivation", async () => {
    const cookie = await startSession();
    // deactivateEmployee also deletes the sessions, so it cannot set up this state.
    db.update(employees)
      .set({ deactivatedAt: new Date() })
      .where(eq(employees.username, username))
      .run();

    const response = await request(app).get("/auth/me").set("Cookie", cookie);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: "unauthenticated" });
  });
});
