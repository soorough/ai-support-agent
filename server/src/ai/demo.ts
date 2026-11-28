import type { AiClient } from "./types.js";

/**
 * Used when no OPENROUTER_API_KEY is configured, so `docker compose up`
 * still produces a working app for anyone trying it without a key.
 */
export function createDemoClient(): AiClient {
  return {
    async reply(messages) {
      const last = [...messages].reverse().find((m) => m.role === "user");
      return [
        "I'm running in demo mode because no `OPENROUTER_API_KEY` is configured on the server, so I can't generate a real answer yet.",
        last ? `\n\nYou asked: "${last.content.slice(0, 200)}"` : "",
        "\n\nAdd a free key from openrouter.ai to `server/.env` and restart to chat with the real assistant.",
      ].join("");
    },
  };
}
