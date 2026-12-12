import type { UserRole } from "../utils/auth.js";

declare global {
  namespace Express {
    interface Request {
      auth?: { userId: string; companyId: string; role: UserRole; email: string };
      requestId?: string;
    }
  }
}

export {};
