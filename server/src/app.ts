import express from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import type { AppConfig } from "./config.js";
import type { AiClient } from "./ai/types.js";
import { authRouter } from "./routes/auth.js";
import { chatRouter } from "./routes/chat.js";
import { errorHandler, notFound } from "./middleware/errors.js";

export interface AppDeps {
  config: AppConfig;
  ai: AiClient;
}

/**
 * Builds the Express app. Dependencies are passed in so tests can supply
 * their own config and a fake AI client.
 */
export function createApp({ config, ai }: AppDeps) {
  const app = express();

  app.set("trust proxy", config.trustProxy);
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(express.json({ limit: "32kb" }));
  app.use(cookieParser());

  if (config.logRequests) {
    app.use((req, res, next) => {
      const start = Date.now();
      res.on("finish", () => {
        console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - start}ms`);
      });
      next();
    });
  }

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/auth", authRouter(config));
  app.use("/chat", chatRouter(config, ai));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
