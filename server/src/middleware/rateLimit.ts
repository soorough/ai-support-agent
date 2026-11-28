import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import type { RateLimitConfig } from "../config.js";

export function authLimiter(cfg: RateLimitConfig) {
  return rateLimit({
    windowMs: cfg.windowMs,
    limit: cfg.max,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many attempts. Please wait a few minutes and try again." },
  });
}

/** Keyed per user (falls back to IP), so must run after requireAuth. */
export function chatLimiter(cfg: RateLimitConfig) {
  return rateLimit({
    windowMs: cfg.windowMs,
    limit: cfg.max,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => req.userId ?? ipKeyGenerator(req.ip ?? ""),
    message: { error: "You're sending messages too quickly. Please wait a moment." },
  });
}
