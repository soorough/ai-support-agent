import type { RequestHandler, Response } from "express";
import jwt from "jsonwebtoken";
import type { AppConfig } from "../config.js";

export const AUTH_COOKIE = "va_token";

interface TokenPayload {
  sub: string;
}

export function setAuthCookie(res: Response, userId: string, config: AppConfig) {
  const token = jwt.sign({ sub: userId } satisfies TokenPayload, config.jwtSecret, {
    expiresIn: config.jwtExpiresInSeconds,
  });
  res.cookie(AUTH_COOKIE, token, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: "lax",
    maxAge: config.jwtExpiresInSeconds * 1000,
    path: "/",
  });
}

export function clearAuthCookie(res: Response, config: AppConfig) {
  res.clearCookie(AUTH_COOKIE, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: "lax",
    path: "/",
  });
}

export function requireAuth(config: AppConfig): RequestHandler {
  return (req, res, next) => {
    const token: unknown = req.cookies?.[AUTH_COOKIE];
    if (typeof token !== "string" || !token) {
      res.status(401).json({ error: "Not authenticated" });
      return;
    }
    try {
      const payload = jwt.verify(token, config.jwtSecret) as jwt.JwtPayload;
      if (typeof payload.sub !== "string") throw new Error("bad token");
      req.userId = payload.sub;
      next();
    } catch {
      clearAuthCookie(res, config);
      res.status(401).json({ error: "Session expired. Please log in again." });
    }
  };
}
