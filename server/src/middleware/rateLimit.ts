import type { Request } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import type { RateLimitConfig } from "../config.js";

/** The client's IP, preferring a trusted proxy header when one is configured. */
function clientIp(req: Request, clientIpHeader?: string) {
  const fromHeader = clientIpHeader ? req.headers[clientIpHeader] : undefined;
  const raw = Array.isArray(fromHeader) ? fromHeader[0] : fromHeader;
  const ip = raw?.split(",")[0]?.trim() || req.ip || "";
  return ipKeyGenerator(ip);
}

export function authLimiter(cfg: RateLimitConfig, clientIpHeader?: string) {
  return rateLimit({
    windowMs: cfg.windowMs,
    limit: cfg.max,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => clientIp(req, clientIpHeader),
    message: { error: "Too many attempts. Please wait a few minutes and try again." },
  });
}

/** Keyed per user (falls back to IP), so must run after requireAuth. */
export function chatLimiter(cfg: RateLimitConfig, clientIpHeader?: string) {
  return rateLimit({
    windowMs: cfg.windowMs,
    limit: cfg.max,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => req.userId ?? clientIp(req, clientIpHeader),
    message: { error: "You're sending messages too quickly. Please wait a moment." },
  });
}
