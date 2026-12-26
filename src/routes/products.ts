import express, { Router, type Request } from "express";
import type { Db } from "../db/client.js";
import {
  archiveProduct,
  createProduct,
  getProduct,
  listProducts,
  unarchiveProduct,
  updateProduct,
} from "../products.js";
import { productErrorHandler, productId } from "./product-requests.js";

/** Register it after the guard. */
export function productsRouter(db: Db) {
  const router = Router();

  router.post("/products", express.json(), (req, res) => {
    res.status(201).json(createProduct(db, req.body ?? {}));
  });

  router.get("/products", (req, res) => {
    res.json({ products: listProducts(db, req.query) });
  });

  router.get("/products/:id", (req, res) => {
    res.json(getProduct(db, productId(req)));
  });

  router.patch("/products/:id", express.json(), (req: Request<{ id: string }>, res) => {
    res.json(updateProduct(db, productId(req), req.body ?? {}));
  });

  router.post("/products/:id/archive", (req, res) => {
    res.json(archiveProduct(db, productId(req)));
  });

  router.post("/products/:id/unarchive", (req, res) => {
    res.json(unarchiveProduct(db, productId(req)));
  });

  router.use(productErrorHandler);
  return router;
}
