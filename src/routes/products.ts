import express, { Router, type ErrorRequestHandler, type Request } from "express";
import type { Db } from "../db/client.js";
import { createProduct, getProduct, listProducts, ProductError, updateProduct } from "../products.js";

const errorResponses = {
  invalid_product: { status: 400, error: "invalid_request" },
  product_not_found: { status: 404, error: "not_found" },
  sku_taken: { status: 409, error: "sku_taken" },
} satisfies Record<ProductError["code"], { status: number; error: string }>;

/** Answers refused product operations and passes other errors on. */
const productErrorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  // Express could not decode the id, for example "%". It is malformed like any other bad id.
  if (error instanceof URIError) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  if (!(error instanceof ProductError)) {
    next(error);
    return;
  }
  const { status, error: code } = errorResponses[error.code];
  res.status(status).json({ error: code });
};

/** Reads the product id from the path. Throws a ProductError if it is malformed. */
function productId(req: Request<{ id: string }>): number {
  const { id } = req.params;
  if (!/^[1-9]\d{0,14}$/.test(id)) throw new ProductError("product_not_found");
  return Number(id);
}

/** Register it after the guard. */
export function productsRouter(db: Db) {
  const router = Router();

  router.post("/products", express.json(), (req, res) => {
    res.status(201).json(createProduct(db, req.body ?? {}));
  });

  router.get("/products", (_req, res) => {
    res.json({ products: listProducts(db) });
  });

  router.get("/products/:id", (req, res) => {
    res.json(getProduct(db, productId(req)));
  });

  router.patch("/products/:id", express.json(), (req: Request<{ id: string }>, res) => {
    res.json(updateProduct(db, productId(req), req.body ?? {}));
  });

  router.use(productErrorHandler);
  return router;
}
