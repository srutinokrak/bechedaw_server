import type { NextFunction, Request, Response } from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";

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

  try {
    const authOrigin = getAuthOrigin();
    const verificationOptions: Parameters<typeof jwtVerify>[2] = {
      issuer: process.env.JWT_ISSUER ?? authOrigin,
      audience: process.env.JWT_AUDIENCE ?? authOrigin,
    }

    const { payload } = await jwtVerify(token, remoteJwks, verificationOptions);
    const id = typeof payload.sub === "string" ? payload.sub : undefined;

    if (!id) {
      res.status(401).json({ success: false, message: "Invalid authentication token" });
      return;
    }

    const user: AuthenticatedUser = { id };

    if (typeof payload.email === "string") {
      user.email = payload.email;
    }

    if (typeof payload.name === "string") {
      user.name = payload.name;
    }

    if (
      payload.role === "admin" ||
      payload.role === "user" ||
      payload.role === "seller"
    ) {
      user.role = payload.role;
    }

    if (
      payload.sellerStatus === "pending" ||
      payload.sellerStatus === "approved" ||
      payload.sellerStatus === "rejected"
    ) {
      user.sellerStatus = payload.sellerStatus;
    }

    req.user = user;

    next();
  } catch {
    res.status(401).json({ success: false, message: "Invalid or expired authentication token" });
  }
}
