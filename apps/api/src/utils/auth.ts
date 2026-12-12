import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export const roleKeys = ["ADMIN", "FLEET_MANAGER", "DISPATCHER", "GARAGE_MANAGER", "MECHANIC", "DRIVER", "CEO"] as const;
export type UserRole = (typeof roleKeys)[number];
export type AccessClaims = { sub: string; companyId: string; role: UserRole; email: string };

export function signAccessToken(claims: AccessClaims): string {
  return jwt.sign(claims, env.JWT_ACCESS_SECRET, { expiresIn: env.ACCESS_TOKEN_TTL as jwt.SignOptions["expiresIn"], issuer: "fleet-intelligence" });
}

export function verifyAccessToken(token: string): AccessClaims {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: "fleet-intelligence" }) as AccessClaims;
}
