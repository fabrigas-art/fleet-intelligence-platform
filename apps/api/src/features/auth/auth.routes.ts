import { randomBytes, createHash } from "node:crypto";
import { Router, type Response } from "express";
import bcrypt from "bcryptjs";
import { EmailTokenPurpose } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db/prisma.js";
import { authenticate } from "../../middleware/authenticate.js";
import { validateBody } from "../../middleware/validate.js";
import { env } from "../../config/env.js";
import { HttpError } from "../../utils/errors.js";
import { signAccessToken } from "../../utils/auth.js";

export const authRouter = Router();
const loginSchema = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(128), rememberMe: z.boolean().optional() });
const forgotSchema = z.object({ email: z.string().email().max(254) });
const verifySchema = z.object({ token: z.string().min(32).max(256) });
const registerSchema = z.object({
  companyName: z.string().trim().min(2).max(120),
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  email: z.string().email().max(254),
  password: z.string().min(12).max(128).regex(/[a-z]/).regex(/[A-Z]/).regex(/[0-9]/),
});
const resetSchema = z.object({ token: z.string().min(32).max(256), password: z.string().min(12).max(128).regex(/[a-z]/).regex(/[A-Z]/).regex(/[0-9]/) });
const systemRoles = [
  ["ADMIN", "Admin"], ["FLEET_MANAGER", "Fleet Manager"], ["DISPATCHER", "Dispatcher"],
  ["GARAGE_MANAGER", "Garage Manager"], ["MECHANIC", "Mechanic"], ["DRIVER", "Driver"], ["CEO", "CEO"],
] as const;

const refreshCookie = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: env.NODE_ENV === "production" ? "none" as const : "lax" as const,
  path: "/api/auth",
  maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
};
const rememberCookie = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: env.NODE_ENV === "production" ? "none" as const : "lax" as const,
  path: "/api/auth",
};
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

function setSessionCookies(res: Response, refreshToken: string, rememberMe: boolean) {
  res.cookie("fleet_refresh", refreshToken, rememberMe ? refreshCookie : { ...refreshCookie, maxAge: undefined });
  res.cookie("fleet_remember", rememberMe ? "1" : "0", rememberMe ? { ...rememberCookie, maxAge: refreshCookie.maxAge } : rememberCookie);
}

function clearSessionCookies(res: Response) {
  res.clearCookie("fleet_refresh", { ...refreshCookie, maxAge: undefined });
  res.clearCookie("fleet_remember", rememberCookie);
}

async function createRefreshToken(userId: string) {
  const rawToken = randomBytes(48).toString("base64url");
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  await prisma.refreshToken.create({ data: { userId, tokenHash: hashToken(rawToken), expiresAt } });
  return rawToken;
}

function sessionPayload(user: { id: string; companyId: string; email: string; firstName: string; lastName: string; role: { key: string } }) {
  const role = user.role.key as Parameters<typeof signAccessToken>[0]["role"];
  return {
    user: { id: user.id, companyId: user.companyId, email: user.email, name: `${user.firstName} ${user.lastName}`, role },
    accessToken: signAccessToken({ sub: user.id, companyId: user.companyId, email: user.email, role }),
  };
}

authRouter.post("/register", validateBody(registerSchema), async (req, res, next) => {
  try {
    if (env.NODE_ENV === "production") throw new HttpError(503, "Account verification delivery is not configured", "EMAIL_DELIVERY_UNAVAILABLE");
    const email = req.body.email.toLowerCase();
    if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) throw new HttpError(409, "An account with this email already exists", "EMAIL_ALREADY_REGISTERED");
    const passwordHash = await bcrypt.hash(req.body.password, 12);
    const companySlug = `${req.body.companyName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)}-${randomBytes(3).toString("hex")}`;
    const { user, verifyToken } = await prisma.$transaction(async (tx) => {
      const company = await tx.company.create({ data: { name: req.body.companyName, slug: companySlug } });
      const createdRoles = await Promise.all(systemRoles.map(([key, name]) => tx.role.create({
        data: { companyId: company.id, key, name, isSystem: true },
      })));
      const adminRole = createdRoles.find((role) => role.key === "ADMIN")!;
      const createdUser = await tx.user.create({
        data: { companyId: company.id, roleId: adminRole.id, email, passwordHash, firstName: req.body.firstName, lastName: req.body.lastName, status: "INVITED" },
        include: { role: true },
      });
      const rawToken = randomBytes(32).toString("base64url");
      await tx.emailToken.create({ data: { userId: createdUser.id, tokenHash: hashToken(rawToken), purpose: EmailTokenPurpose.VERIFY_EMAIL, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) } });
      return { user: createdUser, verifyToken: rawToken };
    });
    await prisma.auditLog.create({ data: { companyId: user.companyId, userId: user.id, action: "auth.register", entity: "User", entityId: user.id } });
    res.setHeader("x-development-verification-token", verifyToken);
    res.status(201).json({ message: "Account created. Use the development verification token from the response header to verify your email.", user: { id: user.id, email: user.email, role: user.role.key } });
  } catch (error) { next(error); }
});

authRouter.post("/login", validateBody(loginSchema), async (req, res, next) => {
  try {
    const email = req.body.email.toLowerCase();
    const user = await prisma.user.findUnique({ where: { email }, include: { role: true } });
    if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) throw new HttpError(401, "Email or password is incorrect", "INVALID_CREDENTIALS");
    if (user.status !== "ACTIVE") throw new HttpError(403, "This account is not active", "ACCOUNT_INACTIVE");
    if (!user.emailVerifiedAt) throw new HttpError(403, "Verify your email before signing in", "EMAIL_NOT_VERIFIED");
    const [refreshToken] = await Promise.all([
      createRefreshToken(user.id),
      prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }),
      prisma.auditLog.create({ data: { companyId: user.companyId, userId: user.id, action: "auth.login", entity: "User", entityId: user.id, ipAddress: req.ip } }),
    ]);
    setSessionCookies(res, refreshToken, req.body.rememberMe === true);
    res.json(sessionPayload(user));
  } catch (error) { next(error); }
});

authRouter.post("/refresh", async (req, res, next) => {
  try {
    const raw = req.cookies?.fleet_refresh;
    if (typeof raw !== "string") throw new HttpError(401, "Refresh token required", "INVALID_REFRESH_TOKEN");
    const existing = await prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(raw) }, include: { user: { include: { role: true } } } });
    if (!existing || existing.revokedAt || existing.expiresAt <= new Date() || existing.user.status !== "ACTIVE") {
      if (existing && !existing.revokedAt) await prisma.refreshToken.update({ where: { id: existing.id }, data: { revokedAt: new Date() } });
      clearSessionCookies(res);
      throw new HttpError(401, "Refresh token is invalid or expired", "INVALID_REFRESH_TOKEN");
    }
    const nextToken = randomBytes(48).toString("base64url");
    const nextExpiry = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
    await prisma.$transaction(async (tx) => {
      const revoked = await tx.refreshToken.updateMany({ where: { id: existing.id, revokedAt: null }, data: { revokedAt: new Date() } });
      if (revoked.count !== 1) throw new HttpError(401, "Refresh token has already been used", "INVALID_REFRESH_TOKEN");
      await tx.refreshToken.create({ data: { userId: existing.userId, tokenHash: hashToken(nextToken), expiresAt: nextExpiry } });
    });
    setSessionCookies(res, nextToken, req.cookies?.fleet_remember === "1");
    res.json(sessionPayload(existing.user));
  } catch (error) { next(error); }
});

authRouter.post("/logout", async (req, res, next) => {
  try {
    const raw = req.cookies?.fleet_refresh;
    if (typeof raw === "string") {
      await prisma.refreshToken.updateMany({ where: { tokenHash: hashToken(raw), revokedAt: null }, data: { revokedAt: new Date() } });
    }
    clearSessionCookies(res);
    res.status(204).end();
  } catch (error) { next(error); }
});

authRouter.get("/me", authenticate, async (req, res, next) => {
  try {
    const user = await prisma.user.findFirst({
      where: { id: req.auth!.userId, companyId: req.auth!.companyId },
      include: { role: { select: { key: true, name: true } }, company: { select: { id: true, name: true, currency: true, timezone: true } } },
    });
    if (!user) throw new HttpError(404, "User not found", "USER_NOT_FOUND");
    res.json({ user: { id: user.id, email: user.email, name: `${user.firstName} ${user.lastName}`, role: user.role.key, roleName: user.role.name, company: user.company } });
  } catch (error) { next(error); }
});

authRouter.post("/forgot-password", validateBody(forgotSchema), async (req, res, next) => {
  try {
    if (env.NODE_ENV === "production") throw new HttpError(503, "Password reset delivery is not configured", "EMAIL_DELIVERY_UNAVAILABLE");
    const user = await prisma.user.findUnique({ where: { email: req.body.email.toLowerCase() } });
    if (user) {
      const rawToken = randomBytes(32).toString("base64url");
      await prisma.emailToken.create({ data: { userId: user.id, tokenHash: hashToken(rawToken), purpose: EmailTokenPurpose.RESET_PASSWORD, expiresAt: new Date(Date.now() + 30 * 60 * 1000) } });
      res.setHeader("x-development-reset-token", rawToken);
    }
    res.status(202).json({ message: "If the account exists, password reset instructions will be sent." });
  } catch (error) { next(error); }
});

authRouter.post("/verify-email", validateBody(verifySchema), async (req, res, next) => {
  try {
    const token = await prisma.emailToken.findUnique({ where: { tokenHash: hashToken(req.body.token) } });
    if (!token || token.purpose !== EmailTokenPurpose.VERIFY_EMAIL || token.usedAt || token.expiresAt <= new Date()) throw new HttpError(400, "Verification token is invalid or expired", "INVALID_VERIFICATION_TOKEN");
    await prisma.$transaction([
      prisma.user.update({ where: { id: token.userId }, data: { emailVerifiedAt: new Date(), status: "ACTIVE" } }),
      prisma.emailToken.update({ where: { id: token.id }, data: { usedAt: new Date() } }),
    ]);
    res.json({ message: "Email verified. You can now sign in." });
  } catch (error) { next(error); }
});

authRouter.post("/reset-password", validateBody(resetSchema), async (req, res, next) => {
  try {
    const token = await prisma.emailToken.findUnique({ where: { tokenHash: hashToken(req.body.token) } });
    if (!token || token.purpose !== EmailTokenPurpose.RESET_PASSWORD || token.usedAt || token.expiresAt <= new Date()) throw new HttpError(400, "Reset token is invalid or expired", "INVALID_RESET_TOKEN");
    const passwordHash = await bcrypt.hash(req.body.password, 12);
    await prisma.$transaction([
      prisma.user.update({ where: { id: token.userId }, data: { passwordHash } }),
      prisma.emailToken.update({ where: { id: token.id }, data: { usedAt: new Date() } }),
      prisma.refreshToken.updateMany({ where: { userId: token.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    res.json({ message: "Password updated. Sign in with your new password." });
  } catch (error) { next(error); }
});
