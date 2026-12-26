import type { ErrorRequestHandler, RequestHandler } from "express";

/** Answers requests that no route handled. Register it after all routes. */
export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: "not_found" });
};

/** Turns errors into JSON with a single `error` code. Register it after all routes. */
export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  // Express and its body parser mark errors caused by the request with a 4xx status.
  if (error?.status >= 400 && error?.status < 500) {
    res.status(400).json({ error: "invalid_request" });
    return;
  }
  console.error("Unexpected error:", error);
  res.status(500).json({ error: "internal_error" });
};
