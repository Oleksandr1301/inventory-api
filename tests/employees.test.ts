import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import { createEmployee } from "../src/employees.js";
import { createTestDb } from "./test-db.js";

const valid = { username: "olena.k", name: "Olena Koval", password: "correct horse battery" };

describe("createEmployee", () => {
  let db: Db;
  let cleanUp: () => void;

  beforeEach(() => {
    ({ db, cleanUp } = createTestDb());
  });

  afterEach(() => cleanUp());

  it.each(["abc", "a".repeat(32), "Ivan_P-2.0"])("accepts the username %s", async (username) => {
    const employee = await createEmployee(db, { ...valid, username });

    expect(employee.username).toBe(username.toLowerCase());
  });

  it.each(["", "ab", "a".repeat(33), "olena k", "олена", "olena@shop", "olena.\u212A", "olena\n"])(
    "refuses the username %j",
    async (username) => {
      await expect(createEmployee(db, { ...valid, username })).rejects.toMatchObject({
        code: "invalid_username",
      });
    },
  );

  it("refuses a taken username, ignoring case, and keeps the existing employee", async () => {
    await createEmployee(db, valid);

    await expect(
      createEmployee(db, { username: "OLENA.K", name: "Other", password: "another long password" }),
    ).rejects.toMatchObject({ code: "username_taken" });

    const response = await request(createApp(db)).post("/auth/login").send(valid);
    expect(response.body).toMatchObject({ name: "Olena Koval" });
  });

  it.each([12, 128])("accepts a password of %i characters", async (length) => {
    const password = "п".repeat(length);
    await createEmployee(db, { ...valid, password });

    const response = await request(createApp(db))
      .post("/auth/login")
      .send({ username: valid.username, password });
    expect(response.status).toBe(200);
  });

  it.each([
    ["11 characters", "a".repeat(11)],
    ["129 characters", "a".repeat(129)],
    ["11 emoji", "🔑".repeat(11)],
  ])("refuses a password of %s", async (_case, password) => {
    await expect(createEmployee(db, { ...valid, password })).rejects.toMatchObject({
      code: "invalid_password",
    });
  });

  it("refuses a blank name", async () => {
    await expect(createEmployee(db, { ...valid, name: "  " })).rejects.toMatchObject({
      code: "invalid_name",
    });
  });
});
