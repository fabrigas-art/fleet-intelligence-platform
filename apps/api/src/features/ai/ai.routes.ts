import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate.js";
import { validateBody } from "../../middleware/validate.js";
import { HttpError } from "../../utils/errors.js";

export const aiRouter = Router();
aiRouter.use(authenticate);
aiRouter.get("/status", (_req, res) => {
  res.json({ data: { available: false, provider: null, features: ["assistant", "predictive-maintenance", "route-optimization", "risk-analysis"] } });
});
aiRouter.post("/assistant", validateBody(z.object({ prompt: z.string().trim().min(1).max(4000) })), (_req, _res, next) => {
  next(new HttpError(503, "AI inference is not configured for this deployment", "AI_PROVIDER_UNAVAILABLE"));
});
