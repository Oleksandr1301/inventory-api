import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import { createEmployee } from "../src/employees.js";
import { credentials, logIn } from "./log-in.js";
import { createProduct, invalidFields } from "./product-input.js";
import { createTestDb } from "./test-db.js";

describe("changing a product", () => {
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

  const patch = (id: unknown, body?: object) =>
    request(app).patch(`/products/${id}`).set("Cookie", cookie).send(body);

  const read = async (id: number) =>
    (await request(app).get(`/products/${id}`).set("Cookie", cookie)).body;

  it.each([
    ["the SKU", { sku: "чай/2" }, { sku: "ЧАЙ/2" }],
    ["the name", { name: " Black tea " }, { name: "Black tea" }],
    ["the unit", { unit: "pcs" }, { unit: "pcs" }],
    [
      "all fields",
      { sku: "CD-2", name: "Milk", unit: "l" },
      { sku: "CD-2", name: "Milk", unit: "l" },
    ],
  ])("changes %s and keeps the rest", async (_case, change, changed) => {
    const other = await create({ sku: "OTHER" });

    const response = await patch(product.id, change);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ...product, ...changed });
    expect(await read(product.id)).toEqual({ ...product, ...changed });
    expect(await read(other.id)).toEqual(other);
  });

  it("refuses an invalid change and changes nothing", async () => {
    const otherwiseValid = { sku: "CD-2", name: "Milk", unit: "l" };

    for (const [name, field] of invalidFields) {
      for (const change of [field, { ...otherwiseValid, ...field }]) {
        const response = await patch(product.id, change);

        expect(response.status, name).toBe(400);
        expect(response.body, name).toEqual({ error: "invalid_request" });
      }
    }
    expect(await read(product.id)).toEqual(product);
  });

  it("refuses a change without any product field", async () => {
    for (const body of [undefined, {}, [], { stock: 5 }]) {
      const response = await patch(product.id, body);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: "invalid_request" });
    }
  });

  it("refuses the SKU of another product, regardless of case, and changes nothing", async () => {
    await create({ sku: "ЧАЙ-Ї" });

    for (const sku of ["ЧАЙ-Ї", "чай-ї"]) {
      const response = await patch(product.id, { sku, name: "Black tea" });

      expect(response.status).toBe(409);
      expect(response.body).toEqual({ error: "sku_taken" });
    }
    expect(await read(product.id)).toEqual(product);
  });

  it("accepts the product's own SKU in any letter case", async () => {
    for (const sku of ["AB-1", "ab-1"]) {
      const response = await patch(product.id, { sku });

      expect(response.status).toBe(200);
      expect(response.body).toEqual(product);
    }
  });

  it("returns 404 for an unknown or malformed product id", async () => {
    for (const id of [product.id + 1, "abc", `${product.id}abc`, "%"]) {
      const response = await patch(id, { name: "Black tea" });

      expect(response.status, `id ${id}`).toBe(404);
      expect(response.body).toEqual({ error: "not_found" });
    }
  });

  describe("with movements", () => {
    beforeEach(async () => {
      // The stock is zero again, but the movements remain.
      for (const kind of ["receipts", "write-offs"]) {
        const response = await request(app)
          .post(`/products/${product.id}/${kind}`)
          .set("Cookie", cookie)
          .send({ quantity: 2 });
        expect(response.status).toBe(201);
      }
    });

    it("refuses another unit and changes nothing", async () => {
      const response = await patch(product.id, { sku: "CD-2", name: "Milk", unit: "l" });

      expect(response.status).toBe(409);
      expect(response.body).toEqual({ error: "unit_locked" });
      expect(await read(product.id)).toEqual(product);
    });

    it("accepts the current unit, another SKU and another name, and shows the stock", async () => {
      await request(app)
        .post(`/products/${product.id}/receipts`)
        .set("Cookie", cookie)
        .send({ quantity: 1.5 });
      const change = { sku: "CD-2", name: "Milk", unit: "kg" };

      const response = await patch(product.id, change);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ ...product, ...change, stock: 1.5 });
    });

    it("still changes the unit of another product", async () => {
      const other = await create({ sku: "OTHER" });

      expect((await patch(other.id, { unit: "l" })).body).toEqual({ ...other, unit: "l" });
    });
  });
});
