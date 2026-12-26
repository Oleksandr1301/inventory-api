import type * as Crypto from "node:crypto";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import {
  activateEmployee,
  createEmployee,
  deactivateEmployee,
  setPassword,
} from "../src/employees.js";
import { createTestDb } from "./test-db.js";

const credentials = { username: "olena.k", password: "correct horse battery" };

/** When set, receives the next scrypt call instead of running it. */
const gate = vi.hoisted(() => ({ hold: undefined as ((run: () => void) => void) | undefined }));

vi.mock("node:crypto", async (importOriginal) => {
  const original = await importOriginal<typeof Crypto>();
  const run = original.scrypt as (...args: unknown[]) => void;
  return {
    ...original,
    scrypt(...args: unknown[]) {
      const { hold } = gate;
      gate.hold = undefined;
      if (hold) hold(() => run(...args));
      else run(...args);
    },
  };
});

describe("login while the employee is being changed", () => {
  let db: Db;
  let cleanUp: () => void;

  beforeEach(async () => {
    ({ db, cleanUp } = createTestDb());
    await createEmployee(db, { ...credentials, name: "Olena Koval" });
  });

  afterEach(() => {
    gate.hold = undefined;
    cleanUp();
  });

  /** Logs in with the right password and makes the change while that password is being verified. */
  async function logInDuring(change: () => unknown) {
    const verifying = new Promise<() => void>((resolve) => (gate.hold = resolve));
    const login = request(createApp(db))
      .post("/auth/login")
      .send(credentials)
      .then((response) => response);
    const finishVerifying = await verifying;
    await change();
    finishVerifying();
    return login;
  }

  it.each([
    ["deactivated", () => deactivateEmployee(db, credentials.username)],
    ["given a new password", () => setPassword(db, credentials.username, "a brand new password")],
  ])("does not start a session if the employee was %s", async (_case, change) => {
    const response = await logInDuring(change);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: "invalid_credentials" });
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it("starts a session if the change does not affect access", async () => {
    const response = await logInDuring(() => activateEmployee(db, credentials.username));

    expect(response.status).toBe(200);
  });
});
