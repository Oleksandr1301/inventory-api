import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import { createEmployee } from "../src/employees.js";
import { credentials, logIn } from "./log-in.js";
import { createProduct, invalidFields, validProduct } from "./product-input.js";
import { createTestDb } from "./test-db.js";

describe("products", () => {
  let db: Db;
  let cleanUp: () => void;
  let app: ReturnType<typeof createApp>;
  let cookie: string;

  beforeEach(async () => {
    ({ db, cleanUp } = createTestDb());
    await createEmployee(db, { ...credentials, name: "Olena Koval" });
    app = createApp(db);
    cookie = await logIn(app);
  });

  afterEach(() => cleanUp());

  const get = (path: string) => request(app).get(path).set("Cookie", cookie);
  const post = (body: object) => request(app).post("/products").set("Cookie", cookie).send(body);

  const create = (input?: object) => createProduct(app, cookie, input);

  it("creates a product with zero stock that can be read", async () => {
    const response = await post(validProduct);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.any(Number),
      sku: "AB-1",
      name: "Green tea",
      unit: "kg",
      stock: 0,
      archived: false,
    });
    const read = await get(`/products/${response.body.id}`);
    expect(read.status).toBe(200);
    expect(read.body).toEqual(response.body);
  });

  it.each(["pcs", "kg", "l", "m"])("accepts the unit %s", async (unit) => {
    expect((await create({ unit })).unit).toBe(unit);
  });

  it.each([
    ["Latin letters", "ab-1", "AB-1"],
    ["Cyrillic letters", "чай-їґ", "ЧАЙ-ЇҐ"],
    ["every allowed kind of character", "aя0._-/", "AЯ0._-/"],
    ["a decomposed letter", "и\u0306", "\u0419"],
    ["64 characters", "я".repeat(64), "Я".repeat(64)],
  ])("returns an SKU with %s in upper case", async (_case, sku, stored) => {
    expect((await create({ sku })).sku).toBe(stored);
  });

  it("trims the name and accepts 200 characters", async () => {
    expect((await create({ name: `  ${"ч".repeat(200)}\n` })).name).toBe("ч".repeat(200));
  });

  it("allows two products with the same name", async () => {
    const first = await create({ sku: "AB-1" });
    const second = await create({ sku: "AB-2" });

    expect(second.name).toBe(first.name);
    expect(second.id).not.toBe(first.id);
  });

  it("refuses to create an invalid product and creates nothing", async () => {
    for (const [name, field] of invalidFields) {
      const response = await post({ ...validProduct, ...field });

      expect(response.status, name).toBe(400);
      expect(response.body, name).toEqual({ error: "invalid_request" });
    }
    expect((await get("/products")).body).toEqual({ products: [] });
  });

  it.each(["sku", "name", "unit"])("refuses to create a product without %s", async (field) => {
    const response = await post({ ...validProduct, [field]: undefined });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: "invalid_request" });
  });

  it("refuses to create a product without a body", async () => {
    const response = await request(app).post("/products").set("Cookie", cookie);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: "invalid_request" });
  });

  it.each([
    ["the same SKU", "AB-1", "AB-1"],
    ["an SKU in another letter case", "AB-1", "ab-1"],
    ["a Cyrillic SKU in another letter case", "ЧАЙ-ї", "чай-Ї"],
  ])("refuses to create a second product with %s", async (_case, sku, sameSku) => {
    await create({ sku });

    const response = await post({ ...validProduct, sku: sameSku });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: "sku_taken" });
  });

  it("lists all products in Ukrainian alphabetical order", async () => {
    // Neither code points nor letter case give this order: Ґ, Є, І and Ї are the difference.
    const sorted = ["гайка", "Гвинт", "Ґудзик", "Дріт", "Екран", "Євровинт", "Жердина"];
    sorted.push("Ирій", "Ізолента", "Їжак", "Йод", "Яблуко");
    for (const [index, name] of sorted.toReversed().entries()) {
      await create({ sku: `AB-${index}`, name });
    }

    const response = await get("/products");

    expect(response.status).toBe(200);
    expect(response.body.products.map(({ name }: { name: string }) => name)).toEqual(sorted);
  });

  it("lists products with the same name by id", async () => {
    const first = await create({ sku: "C" });
    const second = await create({ sku: "A" });
    const third = await create({ sku: "B" });

    expect((await get("/products")).body).toEqual({ products: [first, second, third] });
  });

  it("returns 404 for an unknown or malformed product id", async () => {
    const { id } = await create();
    const ids = [id + 1, 0, -1, "abc", `${id}abc`, `${id}.0`, `0x${id}`, `%20${id}`, "%"];
    ids.push("%E0%A4%A", "9".repeat(30));

    for (const unknown of ids) {
      const response = await get(`/products/${unknown}`);

      expect(response.status, `id ${unknown}`).toBe(404);
      expect(response.body).toEqual({ error: "not_found" });
    }
  });

  it("returns 401 from every endpoint without a session, even for a malformed body", async () => {
    const { id } = await create();
    const malformed = (test: request.Test) =>
      test.set("Content-Type", "application/json").send('{"sku":');

    for (const response of [
      await request(app).get("/products"),
      await request(app).get(`/products/${id}`),
      await request(app).post("/products").send({ ...validProduct, sku: "AB-2" }),
      await malformed(request(app).post("/products")),
      await request(app).patch(`/products/${id}`).send({ name: "Black tea" }),
      await malformed(request(app).patch(`/products/${id}`)),
    ]) {
      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: "unauthenticated" });
    }
  });
});
