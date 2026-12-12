import type { NextFunction, Request, Response } from "express";
import { prisma } from "../db/prisma.js";
import { HttpError } from "../utils/errors.js";
import { roleKeys, verifyAccessToken } from "../utils/auth.js";

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.header("authorization");
    if (!header?.startsWith("Bearer ")) throw new HttpError(401, "Authentication required", "UNAUTHENTICATED");
    const claims = verifyAccessToken(header.slice(7));
    if (!roleKeys.includes(claims.role)) throw new HttpError(401, "Invalid access token", "INVALID_TOKEN");
    const user = await prisma.user.findFirst({
      where: { id: claims.sub, companyId: claims.companyId, status: "ACTIVE" },
      select: { id: true },
    });
    if (!user) throw new HttpError(401, "Account is unavailable", "UNAUTHENTICATED");
    req.auth = { userId: claims.sub, companyId: claims.companyId, role: claims.role, email: claims.email };
    next();
  } catch (error) {
    next(error);
  }
}

export function authorize(...allowed: (typeof roleKeys)[number][]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) return next(new HttpError(401, "Authentication required", "UNAUTHENTICATED"));
    if (!allowed.includes(req.auth.role)) return next(new HttpError(403, "You do not have permission to perform this action", "FORBIDDEN"));
    next();
  };
}
