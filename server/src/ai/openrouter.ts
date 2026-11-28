import { AiQuotaExceededError, AiUnavailableError, type AiClient, type ChatMessage } from "./types.js";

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
  choices?: { message?: { content?: string | null }; finish_reason?: string | null }[];
  error?: { message?: string };
}

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
// Generous, because some free models spend part of the budget on hidden reasoning.
const MAX_TOKENS = 2000;

/** A reply that hit the token limit mid-answer. Kept as a last resort if no model does better. */
class TruncatedReplyError extends Error {
  constructor(
    model: string,
    public partial: string,
  ) {
    super(`${model} hit the token limit (truncated reply)`);
  }
}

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
      body: JSON.stringify({ model, messages, temperature: 0.3, max_tokens: MAX_TOKENS }),
      signal: AbortSignal.timeout(options.timeoutMs),
    });

    const body = (await res.json().catch(() => ({}))) as CompletionResponse;
    if (res.status === 429 && /per-day|daily/i.test(body.error?.message ?? "")) {
      // Shared by every free model on the account, so there's no point trying the others.
      throw new AiQuotaExceededError();
    }
    if (!res.ok) {
      throw new Error(`${model} responded ${res.status}: ${body.error?.message ?? "unknown error"}`);
    }
    const choice = body.choices?.[0];
    const content = choice?.message?.content?.trim();
    if (!content) throw new Error(`${model} returned an empty reply`);
    if (choice?.finish_reason === "length") throw new TruncatedReplyError(model, content);
    return content;
  }

  return {
    async reply(messages) {
      const failures: string[] = [];
      let partial: string | undefined;
      for (let pass = 0; pass < 2; pass++) {
        if (pass > 0) await new Promise((r) => setTimeout(r, options.retryDelayMs ?? 1500));
        for (const model of options.models) {
          try {
            return await callModel(model, messages);
          } catch (err) {
            if (err instanceof AiQuotaExceededError) {
              console.error("[ai] OpenRouter daily free-model quota exhausted");
              if (partial) return partial;
              throw err;
            }
            if (err instanceof TruncatedReplyError) partial ??= err.partial;
            failures.push(err instanceof Error ? err.message : String(err));
          }
        }
        // A cut-off answer beats no answer, but only after every model has had a chance.
        if (partial) return partial;
      }
      console.error("[ai] all models failed:", failures.join(" | "));
      throw new AiUnavailableError();
    },
  };
}
