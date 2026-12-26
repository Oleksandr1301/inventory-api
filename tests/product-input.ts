import request from "supertest";
import { expect } from "vitest";
import type { createApp } from "../src/app.js";

export const validProduct = { sku: "AB-1", name: "Green tea", unit: "kg" };

/** Creates a product, valid unless the input says otherwise, and returns it. */
export async function createProduct(
  app: ReturnType<typeof createApp>,
  cookie: string,
  input: object = {},
) {
  const response = await request(app)
    .post("/products")
    .set("Cookie", cookie)
    .send({ ...validProduct, ...input });
  expect(response.status).toBe(201);
  return response.body;
}

/** Values of single fields that the API must refuse, both on creation and on change. */
export const invalidFields: [string, object][] = [
  ["an empty SKU", { sku: "" }],
  ["an SKU of 65 characters", { sku: "A".repeat(65) }],
  ["an SKU with a space", { sku: "AB 1" }],
  ["an SKU with surrounding spaces", { sku: " AB-1 " }],
  ["an SKU ending with a line break", { sku: "AB-1\n" }],
  ["an SKU with a forbidden character", { sku: "AB#1" }],
  ["an SKU that is not a string", { sku: 1 }],
  ["a null SKU", { sku: null }],
  ["an empty name", { name: "" }],
  ["a blank name", { name: " \t " }],
  ["a name of 201 characters", { name: "ч".repeat(201) }],
  ["a name that is not a string", { name: ["Green tea"] }],
  ["a null name", { name: null }],
  ["an unknown unit", { unit: "box" }],
  ["a unit in upper case", { unit: "KG" }],
  ["a unit that is not a string", { unit: ["kg"] }],
  ["a null unit", { unit: null }],
];
