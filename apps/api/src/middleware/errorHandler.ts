import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { HttpError } from "../utils/errors.js";

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Request validation failed", details: error.flatten().fieldErrors }, requestId: req.requestId });
    return;
  }
  if (error instanceof HttpError) {
    res.status(error.statusCode).json({ error: { code: error.code, message: error.message }, requestId: req.requestId });
    return;
  }
  if (process.env.NODE_ENV !== "test") console.error({ requestId: req.requestId, error });
  res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred" }, requestId: req.requestId });
};
