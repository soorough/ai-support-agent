import { describe, expect, it } from "vitest";
import { createOpenRouterClient } from "../src/ai/openrouter.js";
import { AiQuotaExceededError, AiUnavailableError } from "../src/ai/types.js";

type Reply = { status: number; content?: string; finish?: string; error?: string };

/** Fake fetch that answers per model, in call order, and records which models were tried. */
function fakeFetch(script: Record<string, Reply[]>) {
  const calls: string[] = [];
  const impl = (async (_url: string, init: RequestInit) => {
    const { model } = JSON.parse(String(init.body)) as { model: string };
    calls.push(model);
    const next = script[model]?.shift() ?? { status: 429 };
    const body =
      next.status === 200
        ? { choices: [{ message: { content: next.content }, finish_reason: next.finish ?? "stop" }] }
        : { error: { message: next.error ?? "Provider returned error" } };
    return new Response(JSON.stringify(body), { status: next.status });
  }) as typeof fetch;
  return { impl, calls };
}

function client(script: Record<string, Reply[]>, models = ["a", "b"]) {
  const fake = fakeFetch(script);
  const ai = createOpenRouterClient({
    apiKey: "test",
    models,
    appUrl: "http://localhost",
    timeoutMs: 1000,
    retryDelayMs: 0,
    fetchImpl: fake.impl,
  });
  return { ai, calls: fake.calls };
}

const prompt = [{ role: "user" as const, content: "hi" }];

describe("OpenRouter client", () => {
  it("returns the first model's reply", async () => {
    const { ai, calls } = client({ a: [{ status: 200, content: "hello" }] });
    expect(await ai.reply(prompt)).toBe("hello");
    expect(calls).toEqual(["a"]);
  });

  it("falls back to the next model when one is rate-limited", async () => {
    const { ai, calls } = client({ a: [{ status: 429 }], b: [{ status: 200, content: "from b" }] });
    expect(await ai.reply(prompt)).toBe("from b");
    expect(calls).toEqual(["a", "b"]);
  });

  it("makes a second pass when every model fails the first time", async () => {
    const { ai, calls } = client({
      a: [{ status: 429 }, { status: 200, content: "retry worked" }],
      b: [{ status: 503 }],
    });
    expect(await ai.reply(prompt)).toBe("retry worked");
    expect(calls).toEqual(["a", "b", "a"]);
  });

  it("skips a truncated reply in favour of a complete one", async () => {
    const { ai } = client({
      a: [{ status: 200, content: "cut off mid-sent", finish: "length" }],
      b: [{ status: 200, content: "complete answer" }],
    });
    expect(await ai.reply(prompt)).toBe("complete answer");
  });

  it("uses a truncated reply only when nothing better is available", async () => {
    const { ai } = client({
      a: [{ status: 200, content: "partial answer", finish: "length" }],
      b: [{ status: 429 }],
    });
    expect(await ai.reply(prompt)).toBe("partial answer");
  });

  it("treats empty replies as failures", async () => {
    const { ai } = client({ a: [{ status: 200, content: "  " }], b: [{ status: 200, content: "ok" }] });
    expect(await ai.reply(prompt)).toBe("ok");
  });

  it("throws AiUnavailableError when every model keeps failing", async () => {
    const { ai, calls } = client({});
    await expect(ai.reply(prompt)).rejects.toBeInstanceOf(AiUnavailableError);
    expect(calls).toEqual(["a", "b", "a", "b"]);
  });

  it("stops immediately when the daily free-model quota is used up", async () => {
    const { ai, calls } = client({
      a: [{ status: 429, error: "Rate limit exceeded: free-models-per-day. Add 10 credits..." }],
      b: [{ status: 200, content: "never reached" }],
    });
    const err = await ai.reply(prompt).catch((e) => e);
    expect(err).toBeInstanceOf(AiQuotaExceededError);
    expect(err.message).toMatch(/today's usage limit/);
    expect(calls).toEqual(["a"]);
  });
});
