import { AiUnavailableError, type AiClient, type ChatMessage } from "./types.js";

interface OpenRouterOptions {
  apiKey: string;
  /** Tried in order; the next one is used if a model is rate-limited or down. */
  models: string[];
  appUrl: string;
  timeoutMs: number;
  fetchImpl?: typeof fetch;
  /** Pause before the second pass over the models (free models are often briefly rate-limited). */
  retryDelayMs?: number;
}

interface CompletionResponse {
  choices?: { message?: { content?: string | null } }[];
  error?: { message?: string };
}

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";

export function createOpenRouterClient(options: OpenRouterOptions): AiClient {
  const doFetch = options.fetchImpl ?? fetch;

  async function callModel(model: string, messages: ChatMessage[]): Promise<string> {
    const res = await doFetch(ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": options.appUrl,
        "X-Title": "Virallens Assist",
      },
      body: JSON.stringify({ model, messages, temperature: 0.3, max_tokens: 700 }),
      signal: AbortSignal.timeout(options.timeoutMs),
    });

    const body = (await res.json().catch(() => ({}))) as CompletionResponse;
    if (!res.ok) {
      throw new Error(`${model} responded ${res.status}: ${body.error?.message ?? "unknown error"}`);
    }
    const content = body.choices?.[0]?.message?.content?.trim();
    if (!content) throw new Error(`${model} returned an empty reply`);
    return content;
  }

  return {
    async reply(messages) {
      const failures: string[] = [];
      for (let pass = 0; pass < 2; pass++) {
        if (pass > 0) await new Promise((r) => setTimeout(r, options.retryDelayMs ?? 1500));
        for (const model of options.models) {
          try {
            return await callModel(model, messages);
          } catch (err) {
            failures.push(err instanceof Error ? err.message : String(err));
          }
        }
      }
      console.error("[ai] all models failed:", failures.join(" | "));
      throw new AiUnavailableError();
    },
  };
}
