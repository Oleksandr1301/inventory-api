import { and, eq, ne } from "drizzle-orm";
import type { Db } from "./db/client.js";
import { products } from "./db/schema.js";

type ProductErrorCode = "invalid_product" | "product_not_found" | "sku_taken";

/** A product operation was refused. Nothing was changed. */
export class ProductError extends Error {
  constructor(readonly code: ProductErrorCode) {
    super(code);
  }
}

type Product = typeof products.$inferSelect;

const ukrainian = new Intl.Collator("uk");

/** The fields employees choose. */
type ProductField = "sku" | "name" | "unit";

/** Not validated yet. */
export type ProductInput = Partial<Record<ProductField, unknown>>;

/** Returns the product as employees see it. */
function present({ id, sku, name, unit }: Product) {
  // Movements and archiving do not exist yet.
  return { id, sku, name, unit, stock: 0, archived: false };
}

/** Returns the stored form of an SKU. Throws a ProductError if it breaks the rules. */
function parseSku(sku: unknown): string {
  if (typeof sku !== "string") throw new ProductError("invalid_product");
  // Normalize again at the end: upper case of some letters is not in NFC.
  const stored = sku.normalize("NFC").toUpperCase().normalize("NFC");
  // Validate the stored form, because upper case can be longer: "ß" becomes "SS".
  if (!/^[\p{L}0-9._/-]{1,64}$/u.test(stored)) throw new ProductError("invalid_product");
  return stored;
}

function parseName(name: unknown): string {
  const trimmed = typeof name === "string" ? name.trim() : "";
  // Count code points, so a simple emoji is one character.
  const { length } = [...trimmed];
  if (length < 1 || length > 200) throw new ProductError("invalid_product");
  return trimmed;
}

function parseUnit(unit: unknown): Product["unit"] {
  const known = products.unit.enumValues.find((value) => value === unit);
  if (known === undefined) throw new ProductError("invalid_product");
  return known;
}

/** Creates a product. Throws a ProductError if the input is refused. */
export function createProduct(db: Db, input: ProductInput) {
  const product = db
    .insert(products)
    .values({
      sku: parseSku(input.sku),
      name: parseName(input.name),
      unit: parseUnit(input.unit),
      createdAt: new Date(),
    })
    .onConflictDoNothing({ target: products.sku })
    .returning()
    .get();
  if (!product) throw new ProductError("sku_taken");
  return present(product);
}

/** Returns a product. Throws a ProductError if there is no product with this id. */
export function getProduct(db: Db, id: number) {
  const product = db.select().from(products).where(eq(products.id, id)).get();
  if (!product) throw new ProductError("product_not_found");
  return present(product);
}

/** Returns all products, sorted by name in Ukrainian alphabetical order, then by id. */
export function listProducts(db: Db) {
  // SQLite compares code points, so sort here.
  return db
    .select()
    .from(products)
    .all()
    .sort((a, b) => ukrainian.compare(a.name, b.name) || a.id - b.id)
    .map(present);
}

/** Changes the given fields of a product. Throws a ProductError if the change is refused. */
export function updateProduct(db: Db, id: number, input: ProductInput) {
  const change: Partial<Pick<Product, ProductField>> = {};
  if (input.sku !== undefined) change.sku = parseSku(input.sku);
  if (input.name !== undefined) change.name = parseName(input.name);
  if (input.unit !== undefined) change.unit = parseUnit(input.unit);
  if (Object.keys(change).length === 0) throw new ProductError("invalid_product");

  // Immediate, so that no other process can take the SKU between the check and the change.
  return db.transaction(
    (tx) => {
      const found = tx.select({ id: products.id }).from(products).where(eq(products.id, id)).get();
      if (!found) throw new ProductError("product_not_found");
      if (change.sku !== undefined) {
        const other = tx
          .select({ id: products.id })
          .from(products)
          .where(and(eq(products.sku, change.sku), ne(products.id, id)))
          .get();
        if (other) throw new ProductError("sku_taken");
      }
      return present(
        tx.update(products).set(change).where(eq(products.id, id)).returning().get(),
      );
    },
    { behavior: "immediate" },
  );
}
