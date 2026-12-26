import { and, eq, isNotNull, isNull, ne, sql } from "drizzle-orm";
import type { Db } from "./db/client.js";
import { movements, products } from "./db/schema.js";
import { fromThousandths } from "./quantities.js";

type ProductErrorCode =
  | "invalid_product"
  | "invalid_filter"
  | "product_not_found"
  | "sku_taken"
  | "unit_locked"
  | "stock_not_empty";

/** A product operation was refused and nothing was changed, or a list filter is invalid. */
export class ProductError extends Error {
  constructor(readonly code: ProductErrorCode) {
    super(code);
  }
}

export type Product = typeof products.$inferSelect;

const ukrainian = new Intl.Collator("uk");

/** The fields employees choose. */
type ProductField = "sku" | "name" | "unit";

/** Not validated yet. */
export type ProductInput = Partial<Record<ProductField, unknown>>;

/** Query parameters. Not validated yet. */
export type ProductFilter = Partial<Record<"archived", unknown>>;

/** Returns the product as employees see it. */
function present({ id, sku, name, unit, archivedAt }: Product, stockThousandths: number) {
  const stock = fromThousandths(stockThousandths);
  return { id, sku, name, unit, stock, archived: archivedAt !== null };
}

/** Selects products together with their stock in thousandths, calculated from movements. */
function selectWithStock(db: Pick<Db, "select">) {
  const change = sql`case ${movements.type} when 'receipt' then ${movements.quantity} else -${movements.quantity} end`;
  return db
    .select({
      product: products,
      stockThousandths: sql<number>`coalesce(sum(${change}), 0)`,
    })
    .from(products)
    .leftJoin(movements, eq(movements.productId, products.id))
    .groupBy(products.id);
}

/**
 * Returns a product and its stock in thousandths. Throws a ProductError if there is no product
 * with this id.
 */
export function findProductWithStock(db: Pick<Db, "select">, id: number) {
  const found = selectWithStock(db).where(eq(products.id, id)).get();
  if (!found) throw new ProductError("product_not_found");
  return found;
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
  return present(product, 0);
}

/** Returns a product. Throws a ProductError if there is no product with this id. */
export function getProduct(db: Db, id: number) {
  const { product, stockThousandths } = findProductWithStock(db, id);
  return present(product, stockThousandths);
}

/** Returns whether to list archived products. Throws a ProductError if the value is invalid. */
function parseArchived(archived: unknown): boolean {
  if (archived === undefined || archived === "false") return false;
  if (archived === "true") return true;
  throw new ProductError("invalid_filter");
}

/**
 * Returns all active products, or all archived ones if the filter asks for them, sorted by name in
 * Ukrainian alphabetical order, then by id. Throws a ProductError if the filter is invalid.
 */
export function listProducts(db: Db, filter: ProductFilter) {
  const archived = parseArchived(filter.archived);
  // SQLite compares code points, so sort here.
  return selectWithStock(db)
    .where(archived ? isNotNull(products.archivedAt) : isNull(products.archivedAt))
    .all()
    .sort((a, b) => ukrainian.compare(a.product.name, b.product.name) || a.product.id - b.product.id)
    .map(({ product, stockThousandths }) => present(product, stockThousandths));
}

/** Changes the given fields of a product. Throws a ProductError if the change is refused. */
export function updateProduct(db: Db, id: number, input: ProductInput) {
  const change: Partial<Pick<Product, ProductField>> = {};
  if (input.sku !== undefined) change.sku = parseSku(input.sku);
  if (input.name !== undefined) change.name = parseName(input.name);
  if (input.unit !== undefined) change.unit = parseUnit(input.unit);
  if (Object.keys(change).length === 0) throw new ProductError("invalid_product");

  // Immediate, so that no other process can take the SKU or record a movement between the checks
  // and the change.
  return db.transaction(
    (tx) => {
      const { product, stockThousandths } = findProductWithStock(tx, id);
      if (change.unit !== undefined && change.unit !== product.unit) {
        const movement = tx
          .select({ id: movements.id })
          .from(movements)
          .where(eq(movements.productId, id))
          .limit(1)
          .get();
        if (movement) throw new ProductError("unit_locked");
      }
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
        stockThousandths,
      );
    },
    { behavior: "immediate" },
  );
}

/**
 * Archives a product; an archived one stays as it is. Throws a ProductError if there is no such
 * product or it has stock.
 */
export function archiveProduct(db: Db, id: number) {
  return setArchived(db, id, true);
}

/**
 * Unarchives a product; an active one stays as it is. Throws a ProductError if there is no such
 * product.
 */
export function unarchiveProduct(db: Db, id: number) {
  return setArchived(db, id, false);
}

function setArchived(db: Db, id: number, archived: boolean) {
  // Immediate, so that no other process can record a movement between the checks and the change.
  return db.transaction(
    (tx) => {
      const { product, stockThousandths } = findProductWithStock(tx, id);
      if ((product.archivedAt !== null) === archived) return present(product, stockThousandths);
      if (archived && stockThousandths !== 0) throw new ProductError("stock_not_empty");
      const archivedAt = archived ? new Date() : null;
      return present(
        tx.update(products).set({ archivedAt }).where(eq(products.id, id)).returning().get(),
        stockThousandths,
      );
    },
    { behavior: "immediate" },
  );
}
