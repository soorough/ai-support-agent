import { z } from "zod";

/**
 * Environment switching: each NODE_ENV gets a profile of sensible defaults,
 * and any value can still be overridden by an environment variable.
 */
export type Environment = "development" | "production" | "test";

export interface RateLimitConfig {
  windowMs: number;
  max: number;
}

export interface AppConfig {
  env: Environment;
  port: number;
  mongoUri: string;
  jwtSecret: string;
  jwtExpiresInSeconds: number;
  cookieSecure: boolean;
  trustProxy: number;
  /**
   * Header holding the real client IP when a proxy doesn't set X-Forwarded-For
   * (e.g. Vercel rewrites send it as x-vercel-forwarded-for). Used for per-IP rate limits.
   */
  clientIpHeader: string | undefined;
  logRequests: boolean;
  rateLimits: {
    auth: RateLimitConfig;
    chat: RateLimitConfig;
  };
  openRouter: {
    apiKey: string | undefined;
    models: string[];
    appUrl: string;
    timeoutMs: number;
  };
  /** How many stored messages (including the new one) are sent to the model. */
  historyWindow: number;
}

const DEFAULT_MODELS = [
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  // OpenRouter's router across whichever free models are currently available.
  "openrouter/free",
];

const SEVEN_DAYS = 7 * 24 * 60 * 60;

const profiles: Record<Environment, Omit<AppConfig, "env" | "openRouter" | "clientIpHeader">> = {
  development: {
    port: 4000,
    mongoUri: "mongodb://localhost:27017/virallens-assist",
    jwtSecret: "dev-only-secret-change-me",
    jwtExpiresInSeconds: SEVEN_DAYS,
    cookieSecure: false,
    trustProxy: 1,
    logRequests: true,
    rateLimits: {
      auth: { windowMs: 15 * 60_000, max: 100 },
      chat: { windowMs: 60_000, max: 60 },
    },
    historyWindow: 20,
  },
  production: {
    port: 4000,
    mongoUri: "",
    jwtSecret: "",
    jwtExpiresInSeconds: SEVEN_DAYS,
    cookieSecure: true,
    trustProxy: 1,
    logRequests: true,
    rateLimits: {
      auth: { windowMs: 15 * 60_000, max: 10 },
      chat: { windowMs: 60_000, max: 20 },
    },
    historyWindow: 20,
  },
  test: {
    port: 0,
    mongoUri: "",
    jwtSecret: "test-secret",
    jwtExpiresInSeconds: SEVEN_DAYS,
    cookieSecure: false,
    trustProxy: 0,
    logRequests: false,
    rateLimits: {
      auth: { windowMs: 15 * 60_000, max: 10_000 },
      chat: { windowMs: 60_000, max: 10_000 },
    },
    historyWindow: 20,
  },
};

const optionalInt = z.coerce.number().int().nonnegative().optional();
const optionalBool = z
  .enum(["true", "false", "1", "0"])
  .transform((v) => v === "true" || v === "1")
  .optional();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: optionalInt,
  MONGODB_URI: z.string().min(1).optional(),
  JWT_SECRET: z.string().min(1).optional(),
  COOKIE_SECURE: optionalBool,
  TRUST_PROXY: optionalInt,
  CLIENT_IP_HEADER: z.string().min(1).optional(),
  OPENROUTER_API_KEY: z.string().min(1).optional(),
  OPENROUTER_MODEL: z.string().min(1).optional(),
  APP_URL: z.string().min(1).optional(),
  AUTH_RATE_LIMIT_MAX: optionalInt,
  CHAT_RATE_LIMIT_MAX: optionalInt,
});

export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  // Treat empty strings (common in .env files) as "not set".
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, v]) => v !== undefined && v !== ""),
  );
  const env = envSchema.parse(cleaned);
  const base = profiles[env.NODE_ENV];

  const config: AppConfig = {
    ...base,
    env: env.NODE_ENV,
    port: env.PORT ?? base.port,
    mongoUri: env.MONGODB_URI ?? base.mongoUri,
    jwtSecret: env.JWT_SECRET ?? base.jwtSecret,
    cookieSecure: env.COOKIE_SECURE ?? base.cookieSecure,
    trustProxy: env.TRUST_PROXY ?? base.trustProxy,
    clientIpHeader: env.CLIENT_IP_HEADER?.toLowerCase(),
    rateLimits: {
      auth: { ...base.rateLimits.auth, max: env.AUTH_RATE_LIMIT_MAX ?? base.rateLimits.auth.max },
      chat: { ...base.rateLimits.chat, max: env.CHAT_RATE_LIMIT_MAX ?? base.rateLimits.chat.max },
    },
    openRouter: {
      apiKey: env.OPENROUTER_API_KEY,
      models: env.OPENROUTER_MODEL
        ? env.OPENROUTER_MODEL.split(",").map((m) => m.trim()).filter(Boolean)
        : DEFAULT_MODELS,
      appUrl: env.APP_URL ?? "http://localhost:8080",
      timeoutMs: 30_000,
    },
  };

  if (config.env === "production") {
    const missing = [
      !config.mongoUri && "MONGODB_URI",
      !config.jwtSecret && "JWT_SECRET",
    ].filter(Boolean);
    if (missing.length) {
      throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
    }
  }

  return config;
}
