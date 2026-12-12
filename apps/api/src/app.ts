import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { env } from "./config/env.js";
import { prisma } from "./db/prisma.js";
import { requestContext } from "./middleware/requestContext.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { authRouter } from "./features/auth/auth.routes.js";
import { vehiclesRouter } from "./features/vehicles/vehicles.routes.js";
import { tripsRouter } from "./features/trips/trips.routes.js";
import { operationsRouter } from "./features/operations/operations.routes.js";
import { resourcesRouter } from "./features/resources/resources.routes.js";
import { aiRouter } from "./features/ai/ai.routes.js";

export const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(requestContext);
app.use(helmet());
app.use(cors({
  origin: env.WEB_ORIGIN,
  credentials: true,
  methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id"],
  exposedHeaders: env.NODE_ENV === "development" ? ["x-request-id", "x-development-verification-token", "x-development-reset-token"] : ["x-request-id"],
}));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use("/api/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false }));
app.get("/health", (_req, res) => res.json({ status: "ok", service: "fleet-api", timestamp: new Date().toISOString() }));
app.get("/health/ready", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ready", service: "fleet-api", timestamp: new Date().toISOString() });
  } catch {
    res.status(503).json({ status: "not_ready", service: "fleet-api" });
  }
});
app.use("/api/auth", authRouter);
app.use("/api/vehicles", vehiclesRouter);
app.use("/api/trips", tripsRouter);
app.use("/api", operationsRouter);
app.use("/api", resourcesRouter);
app.use("/api/ai", aiRouter);
app.use((_req, res) => res.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found" } }));
app.use(errorHandler);
