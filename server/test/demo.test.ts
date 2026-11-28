import { describe, expect, it } from "vitest";
import { createDemoClient } from "../src/ai/demo.js";

const ask = (q: string) => createDemoClient().reply([{ role: "user", content: q }]);

describe("offline FAQ assistant", () => {
  it.each([
    ["How much does the Growth plan cost?", /60,000/],
    ["What services do you offer?", /SEO/],
    ["How does onboarding work?", /7–10 business days/],
    ["Can I get a refund if I cancel?", /non-refundable/],
    ["When are invoices due?", /1st of each month/],
    ["Can you guarantee #1 on Google with SEO?", /can't guarantee/],
    ["What's the weather in Paris?", /support@virallens\.example/],
  ])("answers %j in character", async (question, expected) => {
    expect(await ask(question)).toMatch(expected);
  });

  it("never mentions configuration or API keys", async () => {
    for (const q of ["hi", "pricing", "random question", "talk to a human"]) {
      expect(await ask(q)).not.toMatch(/api.?key|openrouter|\.env|demo mode|server/i);
    }
  });
});
