import express, { Router, type Request } from "express";
import type { Db } from "../db/client.js";
import { createProduct, getProduct, listProducts, updateProduct } from "../products.js";
import { productErrorHandler, productId } from "./product-requests.js";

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
