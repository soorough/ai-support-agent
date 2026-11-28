import "dotenv/config";
import mongoose from "mongoose";
import { loadConfig } from "./config.js";
import { createApp } from "./app.js";
import { createOpenRouterClient } from "./ai/openrouter.js";
import { createDemoClient } from "./ai/demo.js";

async function main() {
  const config = loadConfig();

  const ai = config.openRouter.apiKey
    ? createOpenRouterClient({ ...config.openRouter, apiKey: config.openRouter.apiKey })
    : createDemoClient();
  if (!config.openRouter.apiKey) {
    console.warn("[ai] OPENROUTER_API_KEY is not set — using the offline FAQ assistant. Add a key to enable the real model.");
  } else {
    console.log(`[ai] OpenRouter models: ${config.openRouter.models.join(", ")}`);
  }

  await mongoose.connect(config.mongoUri);
  console.log("[db] connected to MongoDB");

  const app = createApp({ config, ai });
  const server = app.listen(config.port, () => {
    console.log(`[server] ${config.env} server listening on port ${config.port}`);
  });

  const shutdown = async (signal: string) => {
    console.log(`[server] ${signal} received, shutting down`);
    server.close();
    await mongoose.disconnect();
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((err) => {
  console.error("[server] failed to start:", err);
  process.exit(1);
});
