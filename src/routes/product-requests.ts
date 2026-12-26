import type { ErrorRequestHandler, Request } from "express";
import { MovementError } from "../movements.js";
import { ProductError } from "../products.js";

const errorResponses = {
  invalid_product: { status: 400, error: "invalid_request" },
  invalid_filter: { status: 400, error: "invalid_request" },
  invalid_movement: { status: 400, error: "invalid_request" },
  invalid_page: { status: 400, error: "invalid_request" },
  product_not_found: { status: 404, error: "not_found" },
  sku_taken: { status: 409, error: "sku_taken" },
  unit_locked: { status: 409, error: "unit_locked" },
  stock_not_empty: { status: 409, error: "stock_not_empty" },
  product_archived: { status: 409, error: "product_archived" },
  insufficient_stock: { status: 409, error: "insufficient_stock" },
} satisfies Record<ProductError["code"] | MovementError["code"], { status: number; error: string }>;

/** Answers refused product and movement operations and passes other errors on. */
export const productErrorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  // Express could not decode the id, for example "%". It is malformed like any other bad id.
  if (error instanceof URIError) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  if (!(error instanceof ProductError || error instanceof MovementError)) {
    next(error);
    return;
  }
  const { status, error: code } = errorResponses[error.code];
  res.status(status).json({ error: code });
};

/** Reads the product id from the path. Throws a ProductError if it is malformed. */
export function productId(req: Request<{ id: string }>): number {
  const { id } = req.params;
  if (!/^[1-9]\d{0,14}$/.test(id)) throw new ProductError("product_not_found");
  return Number(id);
}
