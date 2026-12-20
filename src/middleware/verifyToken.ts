import type { NextFunction, Request, Response } from "express";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import type { User } from "../modules/user/model.js";
import { userIdFilter, userModule } from "../modules/user/user.module.js";

export type AuthenticatedUser = {
  id: string;
  email?: string;
  name?: string;
  role?: "admin" | "user" | "seller";
  sellerStatus?: "pending" | "approved" | "rejected";
};

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

function getJwksUrl(): URL {
  const jwksUrl = process.env.BETTER_AUTH_JWKS_URL;

  if (jwksUrl) {
    return new URL(jwksUrl);
  }

  const betterAuthUrl = process.env.BETTER_AUTH_URL;

  return betterAuthUrl
    ? new URL("/api/auth/jwks", betterAuthUrl)
    : new URL("http://localhost:3000/api/auth/jwks");
}

function getAuthOrigin(): string {
  const authUrl = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  return new URL(authUrl).origin;
}

const remoteJwks = createRemoteJWKSet(getJwksUrl(), {
  cooldownDuration: 30_000,
  timeoutDuration: 5_000,
});

export async function verifyToken(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authorization = req.header("authorization");

  if (!authorization?.startsWith("Bearer ")) {
    res.status(401).json({ success: false, message: "Authentication required" });
    return;
  }

  const token = authorization.slice("Bearer ".length).trim();

  if (!token) {
    res.status(401).json({ success: false, message: "Authentication required" });
    return;
  }

  let payload: JWTPayload;
  try {
    const authOrigin = getAuthOrigin();
    const verificationOptions: Parameters<typeof jwtVerify>[2] = {
      issuer: process.env.JWT_ISSUER ?? authOrigin,
      audience: process.env.JWT_AUDIENCE ?? authOrigin,
    };
    ({ payload } = await jwtVerify(token, remoteJwks, verificationOptions));
  } catch {
    res.status(401).json({ success: false, message: "Invalid or expired authentication token" });
    return;
  }

  const id = typeof payload.sub === "string" ? payload.sub : undefined;
  if (!id) {
    res.status(401).json({ success: false, message: "Invalid authentication token" });
    return;
  }

  let account: User | null;
  try {
    account = await userModule.collection(req.database).findOne(
      userIdFilter(id),
      { projection: { role: 1, sellerStatus: 1, isBanned: 1, email: 1, name: 1 } },
    );
  } catch (error) {
    next(error);
    return;
  }
  if (!account) {
    res.status(401).json({ success: false, message: "Authentication account not found" });
    return;
  }
  if (account.isBanned) {
    res.status(403).json({ success: false, message: "This account is unavailable" });
    return;
  }

  const user: AuthenticatedUser = { id };

  if (typeof account.email === "string") user.email = account.email;
  if (typeof account.name === "string") user.name = account.name;
  if (account.role === "admin" || account.role === "user" || account.role === "seller") {
    user.role = account.role;
  }
  if (
    account.sellerStatus === "pending" ||
    account.sellerStatus === "approved" ||
    account.sellerStatus === "rejected"
  ) {
    user.sellerStatus = account.sellerStatus;
  }

  req.user = user;
  next();
}
