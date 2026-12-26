import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import { createEmployee } from "../src/employees.js";
import { credentials, logIn } from "./log-in.js";
import { createProduct } from "./product-input.js";
import { createTestDb } from "./test-db.js";

describe("archiving products", () => {
  let db: Db;
  let cleanUp: () => void;
  let app: ReturnType<typeof createApp>;
  let cookie: string;
  let product: { id: number; sku: string; name: string; unit: string };

  beforeEach(async () => {
    ({ db, cleanUp } = createTestDb());
    await createEmployee(db, { ...credentials, name: "Olena Koval" });
    app = createApp(db);
    cookie = await logIn(app);
    product = await create();
  });

  afterEach(() => cleanUp());

  const create = (input?: object) => createProduct(app, cookie, input);
  const get = (path: string) => request(app).get(path).set("Cookie", cookie);
  const post = (path: string, body?: object) =>
    request(app).post(path).set("Cookie", cookie).send(body);
  const archive = (id: unknown = product.id) => post(`/products/${id}/archive`);
  const unarchive = (id: unknown = product.id) => post(`/products/${id}/unarchive`);

  it("archives and unarchives a product", async () => {
    const archived = await archive();
    expect(archived.status).toBe(200);
    expect(archived.body).toEqual({ ...product, archived: true });
    expect((await get(`/products/${product.id}`)).body).toEqual({ ...product, archived: true });

    const unarchived = await unarchive();
    expect(unarchived.status).toBe(200);
    expect(unarchived.body).toEqual(product);
    expect((await get(`/products/${product.id}`)).body).toEqual(product);
  });

  it("refuses to archive a product with stock and changes nothing", async () => {
    await post(`/products/${product.id}/receipts`, { quantity: 0.001 });

    const response = await archive();

    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: "stock_not_empty" });
    expect((await get(`/products/${product.id}`)).body).toEqual({ ...product, stock: 0.001 });

    await post(`/products/${product.id}/write-offs`, { quantity: 0.001 });
    expect((await archive()).status).toBe(200);
  });

  it.each(["receipts", "write-offs"])(
    "refuses %s for an archived product until it is unarchived",
    async (kind) => {
      // The archived product has no stock, so product_archived must win over insufficient_stock.
      await archive();

      const response = await post(`/products/${product.id}/${kind}`, { quantity: 1 });

      expect(response.status).toBe(409);
      expect(response.body).toEqual({ error: "product_archived" });
      expect((await get(`/products/${product.id}`)).body).toEqual({ ...product, archived: true });
      expect((await get(`/products/${product.id}/movements`)).body.movements).toEqual([]);

      await unarchive();
      const receipt = await post(`/products/${product.id}/receipts`, { quantity: 2 });
      expect(receipt.status).toBe(201);
      const writeOff = await post(`/products/${product.id}/write-offs`, { quantity: 2 });
      expect(writeOff.status).toBe(201);
    },
  );

  it("lists active and archived products separately", async () => {
    const active = await create({ sku: "CD-2", name: "Milk" });
    await archive();

    for (const query of ["", "?archived=false"]) {
      const response = await get(`/products${query}`);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ products: [active] });
    }
    const archived = await get("/products?archived=true");
    expect(archived.status).toBe(200);
    expect(archived.body).toEqual({ products: [{ ...product, archived: true }] });

    await unarchive();
    expect((await get("/products")).body).toEqual({ products: [product, active] });
    expect((await get("/products?archived=true")).body).toEqual({ products: [] });
  });

  it("refuses an invalid list filter", async () => {
    const queries = ["archived=", "archived=1", "archived=TRUE", "archived=yes"];
    queries.push("archived=true&archived=true");

    for (const query of queries) {
      const response = await get(`/products?${query}`);

      expect(response.status, query).toBe(400);
      expect(response.body, query).toEqual({ error: "invalid_request" });
    }
  });

  it("succeeds without changes when repeated", async () => {
    const active = await unarchive();
    expect(active.status).toBe(200);
    expect(active.body).toEqual(product);

    await archive();
    const archived = await archive();
    expect(archived.status).toBe(200);
    expect(archived.body).toEqual({ ...product, archived: true });
  });

  it("keeps the SKU of an archived product taken until it is changed", async () => {
    await archive();
    const input = { sku: "ab-1", name: "Black tea", unit: "kg" };

    const refused = await post("/products", input);
    expect(refused.status).toBe(409);
    expect(refused.body).toEqual({ error: "sku_taken" });

    const change = { sku: "OLD-1", name: "Old tea" };
    const changed = await request(app)
      .patch(`/products/${product.id}`)
      .set("Cookie", cookie)
      .send(change);
    expect(changed.status).toBe(200);
    expect(changed.body).toEqual({ ...product, ...change, archived: true });
    expect((await post("/products", input)).status).toBe(201);
  });

  it("keeps the history of an archived product available", async () => {
    const receipt = await post(`/products/${product.id}/receipts`, { quantity: 2 });
    const writeOff = await post(`/products/${product.id}/write-offs`, { quantity: 2 });
    await archive();

    const response = await get(`/products/${product.id}/movements`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      movements: [writeOff.body.movement, receipt.body.movement],
      nextBefore: null,
    });
  });

  it.each(["archive", "unarchive"])(
    "returns 404 from %s for an unknown or malformed product id",
    async (action) => {
      for (const id of [product.id + 1, 0, "abc", `${product.id}abc`, "%"]) {
        const response = await post(`/products/${id}/${action}`);

        expect(response.status, `id ${id}`).toBe(404);
        expect(response.body).toEqual({ error: "not_found" });
      }
    },
  );

  it("returns 401 without a session and changes nothing", async () => {
    const other = await create({ sku: "OTHER" });
    await archive(other.id);

    for (const response of [
      await request(app).post(`/products/${product.id}/archive`),
      await request(app).post(`/products/${other.id}/unarchive`),
      await request(app).get("/products?archived=true"),
    ]) {
      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: "unauthenticated" });
    }
    expect((await get("/products")).body).toEqual({ products: [product] });
  });
});
