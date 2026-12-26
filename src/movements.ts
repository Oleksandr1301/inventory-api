import { and, desc, eq, lt } from "drizzle-orm";
import type { Db } from "./db/client.js";
import { employees, movements } from "./db/schema.js";
import { findProductWithStock, type Product } from "./products.js";
import { fromThousandths, toThousandths } from "./quantities.js";
import type { SessionWithEmployee } from "./sessions.js";

type MovementErrorCode =
  | "invalid_movement"
  | "product_archived"
  | "insufficient_stock"
  | "invalid_page";

/** A movement was refused and not recorded, or a requested page of movements is invalid. */
export class MovementError extends Error {
  constructor(readonly code: MovementErrorCode) {
    super(code);
  }
}

type Movement = typeof movements.$inferSelect;
type Author = SessionWithEmployee["employee"];

/** Not validated yet. */
export type MovementInput = Partial<Record<"quantity" | "comment", unknown>>;

/** Query parameters. Not validated yet. */
export type PageInput = Partial<Record<"limit" | "before", unknown>>;

/** Returns the movement as employees see it. */
function present(
  { id, type, quantity, comment, createdAt }: Movement,
  { id: employeeId, username, name }: Author,
) {
  return {
    id,
    type,
    quantity: fromThousandths(quantity),
    comment,
    createdAt: createdAt.toISOString(),
    employee: { id: employeeId, username, name },
  };
}

/** Returns the quantity in thousandths. Throws a MovementError if it breaks the rules. */
function parseQuantity(quantity: unknown, unit: Product["unit"]): number {
  if (typeof quantity !== "number" || !(quantity > 0 && quantity <= 1_000_000)) {
    throw new MovementError("invalid_movement");
  }
  const thousandths = toThousandths(quantity);
  // Refuse a quantity that is too precise instead of rounding it.
  const exact = fromThousandths(thousandths) === quantity;
  if (!exact || (unit === "pcs" && !Number.isInteger(quantity))) {
    throw new MovementError("invalid_movement");
  }
  return thousandths;
}

/** Returns the trimmed comment, or null if there is none. */
function parseComment(comment: unknown): string | null {
  if (comment === undefined || comment === null) return null;
  if (typeof comment !== "string") throw new MovementError("invalid_movement");
  const trimmed = comment.trim();
  // Count code points, so a simple emoji is one character.
  if ([...trimmed].length > 500) throw new MovementError("invalid_movement");
  return trimmed || null;
}

/**
 * Records a movement of a product and returns it with the new stock. Throws a ProductError if
 * there is no such product, and a MovementError if the movement is refused.
 */
export function recordMovement(
  db: Db,
  productId: number,
  type: Movement["type"],
  author: Author,
  input: MovementInput,
) {
  // Immediate, so that no other process can change the stock or the unit or archive the product
  // between the checks and the insert.
  return db.transaction(
    (tx) => {
      const { product, stockThousandths } = findProductWithStock(tx, productId);
      const quantity = parseQuantity(input.quantity, product.unit);
      const comment = parseComment(input.comment);
      if (product.archivedAt !== null) throw new MovementError("product_archived");
      if (type === "write_off" && quantity > stockThousandths) {
        throw new MovementError("insufficient_stock");
      }
      const movement = tx
        .insert(movements)
        .values({ productId, type, quantity, comment, createdAt: new Date(), employeeId: author.id })
        .returning()
        .get();
      const updated = findProductWithStock(tx, productId);
      return {
        movement: present(movement, author),
        stock: fromThousandths(updated.stockThousandths),
      };
    },
    { behavior: "immediate" },
  );
}

/** Reads a positive integer from the query. Throws a MovementError if it is anything else. */
function parsePageNumber(value: unknown): number {
  if (typeof value !== "string" || !/^[1-9]\d{0,14}$/.test(value)) {
    throw new MovementError("invalid_page");
  }
  return Number(value);
}

function parseLimit(value: unknown): number {
  if (value === undefined) return 50;
  const limit = parsePageNumber(value);
  if (limit > 200) throw new MovementError("invalid_page");
  return limit;
}

/**
 * Returns a page of a product's movements, newest first, and where the next page starts. Throws a
 * ProductError if there is no such product, and a MovementError if the page is invalid.
 */
export function listMovements(db: Db, productId: number, page: PageInput) {
  findProductWithStock(db, productId);
  const limit = parseLimit(page.limit);
  const before = page.before === undefined ? undefined : parsePageNumber(page.before);
  // Ids only grow, so a later movement never moves the ones before this id.
  const found = db
    .select({ movement: movements, author: employees })
    .from(movements)
    .innerJoin(employees, eq(movements.employeeId, employees.id))
    .where(
      and(
        eq(movements.productId, productId),
        before === undefined ? undefined : lt(movements.id, before),
      ),
    )
    .orderBy(desc(movements.id))
    // One more than asked for, to see whether there is a next page.
    .limit(limit + 1)
    .all();
  const shown = found.slice(0, limit);
  return {
    movements: shown.map(({ movement, author }) => present(movement, author)),
    nextBefore: found.length > limit ? shown[shown.length - 1]!.movement.id : null,
  };
}
