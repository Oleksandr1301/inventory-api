import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import { createEmployee } from "../src/employees.js";
import { credentials, logIn } from "./log-in.js";
import { createProduct } from "./product-input.js";
import { createTestDb } from "./test-db.js";

describe("receipts and write-offs", () => {
  let db: Db;
  let cleanUp: () => void;
  let app: ReturnType<typeof createApp>;
  let cookie: string;
  let employee: { id: number; username: string; name: string };
  let product: { id: number };

  beforeEach(async () => {
    ({ db, cleanUp } = createTestDb());
    employee = await createEmployee(db, { ...credentials, name: "Olena Koval" });
    app = createApp(db);
    cookie = await logIn(app);
    product = await createProduct(app, cookie);
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanUp();
  });

  const record = (kind: string, id: unknown, body?: object) =>
    request(app).post(`/products/${id}/${kind}`).set("Cookie", cookie).send(body);
  const receive = (quantity: unknown, id = product.id) => record("receipts", id, { quantity });
  const writeOff = (quantity: unknown, id = product.id) => record("write-offs", id, { quantity });

  const stockOf = async (id: number) =>
    (await request(app).get(`/products/${id}`).set("Cookie", cookie)).body.stock;

  it("records a receipt and returns the movement and the new stock", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-02T09:00:00.000Z") });
    cookie = await logIn(app);

    const response = await record("receipts", product.id, { quantity: 2.5, comment: " Order 7\n" });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      movement: {
        id: expect.any(Number),
        type: "receipt",
        quantity: 2.5,
        comment: "Order 7",
        createdAt: "2026-03-02T09:00:00.000Z",
        employee,
      },
      stock: 2.5,
    });
  });

  it("records a write-off and returns the movement and the new stock", async () => {
    await receive(5);

    const response = await record("write-offs", product.id, { quantity: 1.5, comment: "Damaged" });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      movement: {
        id: expect.any(Number),
        type: "write_off",
        quantity: 1.5,
        comment: "Damaged",
        createdAt: expect.any(String),
        employee,
      },
      stock: 3.5,
    });
    expect(await stockOf(product.id)).toBe(3.5);
  });

  it("writes off the entire stock but not more", async () => {
    await receive(2.5);

    const tooMuch = await writeOff(2.501);
    expect(tooMuch.status).toBe(409);
    expect(tooMuch.body).toEqual({ error: "insufficient_stock" });
    expect(await stockOf(product.id)).toBe(2.5);

    const everything = await writeOff(2.5);
    expect(everything.status).toBe(201);
    expect(everything.body.stock).toBe(0);

    expect((await writeOff(0.001)).body).toEqual({ error: "insufficient_stock" });
    expect(await stockOf(product.id)).toBe(0);
  });

  it("adds up fractions exactly", async () => {
    await receive(0.1);
    expect((await receive(0.2)).body.stock).toBe(0.3);
    expect(await stockOf(product.id)).toBe(0.3);

    expect((await writeOff(0.3)).body.stock).toBe(0);
  });

  it("shows the stock of every product in the list, including zero", async () => {
    const soldOut = await createProduct(app, cookie, { sku: "B", name: "B" });
    const unused = await createProduct(app, cookie, { sku: "C", name: "C" });
    await receive(3);
    await receive(4, soldOut.id);
    await writeOff(4, soldOut.id);

    const { body } = await request(app).get("/products").set("Cookie", cookie);

    expect(body.products).toEqual([soldOut, unused, { ...product, stock: 3 }]);
  });

  it("sets the author and time itself", async () => {
    const taras = { username: "taras.b", password: "another long password" };
    const other = await createEmployee(db, { ...taras, name: "Taras Bondar" });
    await receive(1);
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-02T09:00:00.000Z") });
    cookie = await logIn(app, taras);

    const { body } = await record("receipts", product.id, {
      quantity: 1,
      createdAt: "2020-01-01T00:00:00.000Z",
      employee,
      employeeId: employee.id,
      type: "write_off",
    });

    expect(body.movement).toMatchObject({
      type: "receipt",
      createdAt: "2026-03-02T09:00:00.000Z",
      employee: other,
    });
    expect(body.stock).toBe(2);
  });

  it.each([
    ["pcs", 1],
    ["pcs", 1_000_000],
    ["kg", 0.001],
    ["kg", 1.005],
    ["l", 999_999.999],
    ["m", 1_000_000],
  ])("accepts a quantity in %s of %d", async (unit, quantity) => {
    const { id } = await createProduct(app, cookie, { sku: "OTHER", unit });

    const response = await receive(quantity, id);

    expect(response.status).toBe(201);
    expect(response.body.movement.quantity).toBe(quantity);
    expect(await stockOf(id)).toBe(quantity);
  });

  it.each(["receipts", "write-offs"])("refuses invalid %s and records nothing", async (kind) => {
    const pieces = await createProduct(app, cookie, { sku: "OTHER", unit: "pcs" });
    await receive(10);
    await receive(10, pieces.id);
    const invalid: [string, number, object | undefined][] = [
      ["no body", product.id, undefined],
      ["no quantity", product.id, { comment: "Damaged" }],
      ["a null quantity", product.id, { quantity: null }],
      ["a quantity that is a string", product.id, { quantity: "1" }],
      ["a quantity that is a list", product.id, { quantity: [1] }],
      ["a zero quantity", product.id, { quantity: 0 }],
      ["a negative quantity", product.id, { quantity: -1 }],
      ["four decimal places", product.id, { quantity: 1.0001 }],
      ["a very small quantity", product.id, { quantity: 1e-7 }],
      ["an inexact sum", product.id, { quantity: 0.1 + 0.2 }],
      ["a quantity just above the maximum", product.id, { quantity: 1_000_000.001 }],
      ["a barcode as the quantity", product.id, { quantity: 4820000000000 }],
      ["half a piece", pieces.id, { quantity: 0.5 }],
      ["a comment of 501 characters", product.id, { quantity: 1, comment: "ч".repeat(501) }],
      ["a comment that is not a string", product.id, { quantity: 1, comment: 7 }],
    ];

    for (const [name, id, body] of invalid) {
      const response = await record(kind, id, body);

      expect(response.status, name).toBe(400);
      expect(response.body, name).toEqual({ error: "invalid_request" });
    }
    expect(await stockOf(product.id)).toBe(10);
    expect(await stockOf(pieces.id)).toBe(10);
  });

  it.each([
    ["no comment", undefined, null],
    ["a null comment", null, null],
    ["a blank comment", " \n ", null],
    ["500 characters after trimming", ` ${"ч".repeat(500)} `, "ч".repeat(500)],
    ["500 emoji", "🍵".repeat(500), "🍵".repeat(500)],
  ])("accepts %s", async (_case, comment, stored) => {
    const response = await record("receipts", product.id, { quantity: 1, comment });

    expect(response.status).toBe(201);
    expect(response.body.movement.comment).toBe(stored);
  });

  it.each(["receipts", "write-offs"])(
    "returns 404 from %s for an unknown or malformed product id",
    async (kind) => {
      for (const id of [product.id + 1, 0, "abc", `${product.id}abc`, "%"]) {
        const response = await record(kind, id, { quantity: 1 });

        expect(response.status, `id ${id}`).toBe(404);
        expect(response.body).toEqual({ error: "not_found" });
      }
    },
  );

  it.each(["receipts", "write-offs"])(
    "returns 401 from %s without a session, even for a malformed body",
    async (kind) => {
      await receive(5);
      const path = `/products/${product.id}/${kind}`;

      for (const response of [
        await request(app).post(path).send({ quantity: 1 }),
        await request(app).post(path).set("Content-Type", "application/json").send('{"quantity":'),
      ]) {
        expect(response.status).toBe(401);
        expect(response.body).toEqual({ error: "unauthenticated" });
      }
      expect(await stockOf(product.id)).toBe(5);
    },
  );
});
