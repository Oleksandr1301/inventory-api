import express, { Router, type Request } from "express";
import type { Db } from "../db/client.js";
import { listMovements, recordMovement } from "../movements.js";
import { productErrorHandler, productId } from "./product-requests.js";

/** Register it after the guard. */
export function movementsRouter(db: Db) {
  const router = Router();

  router.post("/products/:id/receipts", express.json(), (req: Request<{ id: string }>, res) => {
    res
      .status(201)
      .json(recordMovement(db, productId(req), "receipt", req.employee, req.body ?? {}));
  });

  router.post("/products/:id/write-offs", express.json(), (req: Request<{ id: string }>, res) => {
    res
      .status(201)
      .json(recordMovement(db, productId(req), "write_off", req.employee, req.body ?? {}));
  });

  router.get("/products/:id/movements", (req, res) => {
    res.json(listMovements(db, productId(req), req.query));
  });

  router.use(productErrorHandler);
  return router;
}
