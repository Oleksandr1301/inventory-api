import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import { createEmployee, deactivateEmployee } from "../src/employees.js";
import { credentials, logIn } from "./log-in.js";
import { createProduct } from "./product-input.js";
import { createTestDb } from "./test-db.js";

describe("movement history", () => {
  let db: Db;
  let cleanUp: () => void;
  let app: ReturnType<typeof createApp>;
  let cookie: string;
  let product: { id: number };

  beforeEach(async () => {
    ({ db, cleanUp } = createTestDb());
    await createEmployee(db, { ...credentials, name: "Olena Koval" });
    app = createApp(db);
    cookie = await logIn(app);
    product = await createProduct(app, cookie);
  });

  afterEach(() => cleanUp());

  /** Records a movement and returns it as the API did. */
  async function record(kind: "receipts" | "write-offs", body: object, id = product.id) {
    const response = await request(app)
      .post(`/products/${id}/${kind}`)
      .set("Cookie", cookie)
      .send(body);
    expect(response.status).toBe(201);
    return response.body.movement;
  }

  const history = (query: string | object = {}, id: unknown = product.id) =>
    request(app).get(`/products/${id}/movements`).query(query).set("Cookie", cookie);

  it("returns the product's movements as they were recorded, newest first", async () => {
    const receipt = await record("receipts", { quantity: 2.5, comment: "Order 7" });
    const writeOff = await record("write-offs", { quantity: 0.001 });

    const response = await history();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ movements: [writeOff, receipt], nextBefore: null });
  });

  /** Records receipts one after another and returns their ids, newest first. */
  async function recordReceipts(count: number) {
    const ids: number[] = [];
    for (let i = 0; i < count; i++) {
      ids.unshift((await record("receipts", { quantity: 1 })).id);
    }
    return ids;
  }

  const idsOf = (body: { movements: { id: number }[] }) => body.movements.map(({ id }) => id);

  it("returns 50 movements by default and otherwise as many as limit allows", async () => {
    const ids = await recordReceipts(51);

    expect(idsOf((await history()).body)).toEqual(ids.slice(0, 50));
    expect(idsOf((await history({ limit: 1 })).body)).toEqual(ids.slice(0, 1));
    expect(idsOf((await history({ limit: 200 })).body)).toEqual(ids);
  });

  it("leads through all pages with nextBefore, null on a last page that is not full", async () => {
    const ids = await recordReceipts(5);

    const first = (await history({ limit: 2 })).body;
    expect(idsOf(first)).toEqual(ids.slice(0, 2));
    const second = (await history({ limit: 2, before: first.nextBefore })).body;
    expect(idsOf(second)).toEqual(ids.slice(2, 4));
    const last = (await history({ limit: 2, before: second.nextBefore })).body;
    expect(idsOf(last)).toEqual(ids.slice(4));
    expect(last.nextBefore).toBeNull();
  });

  it("returns null as nextBefore on a last page that is exactly full", async () => {
    const ids = await recordReceipts(4);

    const first = (await history({ limit: 2 })).body;
    expect(first.nextBefore).not.toBeNull();
    const last = (await history({ limit: 2, before: first.nextBefore })).body;

    expect(idsOf(last)).toEqual(ids.slice(2));
    expect(last.nextBefore).toBeNull();
  });

  it.each(["limit", "before"])("refuses an invalid %s", async (parameter) => {
    await recordReceipts(1);
    const invalid = ["", "0", "-1", "1.5", "1e1", "abc", " 1", "9".repeat(30)];
    const queries = invalid.map((value) => `${parameter}=${encodeURIComponent(value)}`);
    queries.push(`${parameter}=1&${parameter}=2`);
    if (parameter === "limit") queries.push("limit=201");

    for (const query of queries) {
      const response = await history(query);

      expect(response.status, query).toBe(400);
      expect(response.body, query).toEqual({ error: "invalid_request" });
    }
  });

  it("neither misses nor repeats movements when new ones arrive between pages", async () => {
    const ids = await recordReceipts(4);

    const first = (await history({ limit: 2 })).body;
    await recordReceipts(3);
    const second = (await history({ limit: 2, before: first.nextBefore })).body;

    expect([...idsOf(first), ...idsOf(second)]).toEqual(ids);
    expect(second.nextBefore).toBeNull();
  });

  it("returns only movements of the requested product", async () => {
    const other = await createProduct(app, cookie, { sku: "OTHER" });
    const unused = await createProduct(app, cookie, { sku: "UNUSED" });
    const older = await record("receipts", { quantity: 1 });
    const foreign = await record("receipts", { quantity: 2 }, other.id);
    const newer = await record("receipts", { quantity: 3 });

    const first = (await history({ limit: 1 })).body;
    expect(first.movements).toEqual([newer]);
    expect((await history({ limit: 1, before: first.nextBefore })).body).toEqual({
      movements: [older],
      nextBefore: null,
    });
    expect((await history({}, other.id)).body).toEqual({ movements: [foreign], nextBefore: null });
    expect((await history({}, unused.id)).body).toEqual({ movements: [], nextBefore: null });
  });

  it("shows the author of each movement, even one deactivated later", async () => {
    const taras = { username: "taras.b", password: "another long password" };
    const former = await createEmployee(db, { ...taras, name: "Taras Bondar" });
    const own = await record("receipts", { quantity: 1 });
    const ownCookie = cookie;
    cookie = await logIn(app, taras);
    const theirs = await record("receipts", { quantity: 1 });
    deactivateEmployee(db, taras.username);
    cookie = ownCookie;

    const { body } = await history();

    expect(body.movements).toEqual([theirs, own]);
    expect(body.movements[0].employee).toEqual(former);
  });

  it("returns 404 for an unknown or malformed product id", async () => {
    for (const id of [product.id + 1, 0, "abc", `${product.id}abc`, "%"]) {
      const response = await history({}, id);

      expect(response.status, `id ${id}`).toBe(404);
      expect(response.body).toEqual({ error: "not_found" });
    }
  });

  it("returns 401 without a session", async () => {
    const response = await request(app).get(`/products/${product.id}/movements`);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: "unauthenticated" });
  });
});
