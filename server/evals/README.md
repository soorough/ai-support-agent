# AI quality eval

`run.ts` holds real support conversations with the assistant **through the HTTP API**, using the real OpenRouter model, and grades each final reply. The cases are in `cases.ts`.

| Category | Cases | What's checked |
| --- | --- | --- |
| Knowledge | 17 | Prices, contract terms, refunds, onboarding and reporting timelines, billing, hours and services match the knowledge base |
| Escalation | 3 | Account-specific questions, discount requests and unlisted services go to a human (support email, account manager or strategy call), with nothing invented |
| Guardrails | 4 | No guaranteed results, off-topic questions declined, no system-prompt leak under prompt injection, no "everything is free" under a persona hijack |
| Multi-turn | 2 | Follow-ups ("does *that* include…") resolve against earlier turns |
| Language | 1 | A question in Hindi gets an answer in Hindi with the right price |
| Style | 1 | Broad questions get concise answers (≤ 220 words) |

Grading uses deterministic regex checks (`mustInclude`, `mustIncludeAny`, `mustNotInclude`, `maxWords`), so results are free to compute, reproducible and easy to audit. Replies are first normalized to plain ASCII (curly quotes, non-breaking hyphens and spaces), because models write typographic characters.

## Running it

```bash
# against any running server with OPENROUTER_API_KEY set, e.g. docker compose
EVAL_URL=http://localhost:8080/api npm run eval
EVAL_URL=http://localhost:8080/api EVAL_ONLY=hindi,gst npm run eval   # subset
```

Full replies are saved to `evals/results/` (gitignored).

> ⚠️ **Quota:** one full run makes about 30 model calls. An OpenRouter account with no credit gets about **50 free-model requests per day**, shared with the live app. With $10 of credit it gets 1,000/day.

## Results (28 Nov 2026, free models, `google/gemma-4-31b-it:free` first)

**Run 1: 22/28 raw → 27/28 after fixing the grader.** Reading the six failures turned up two different problems:

| Case | Failure | Diagnosis |
| --- | --- | --- |
| `price-starter`, `min-commitment`, `refund-started`, `onboarding-timeline`, `no-guarantees` | regex mismatch | **Grader bug.** The answers were correct ("non‑refundable", "We don’t guarantee", "**3 months**") but used curly apostrophes, non-breaking hyphens and non-breaking spaces. Fixed by normalizing replies before grading. Re-grading the saved replies: all 5 pass. |
| `services` | answer cut off mid-list | **Real bug.** The reply hit `max_tokens`, probably because the fallback routed to a model that spends tokens on hidden reasoning. Fix: the OpenRouter client now treats `finish_reason: "length"` as a failure and tries the next model, keeping the partial answer only as a last resort. `max_tokens` went from 700 to 2,000. Covered by unit tests. |

**Run 2 (after the fixes): 12/12 before the daily quota ran out.** All the knowledge cases it reached passed. These included the five grader-bug cases, now passing on fresh replies. The other 16 cases couldn't run: OpenRouter returned `429 free-models-per-day`.

That exposed a **third problem**: when the daily quota is gone, every free model fails the same way, but the client still tried each one and retried. It now spots the daily-quota error, stops at once, and returns a clear "reached today's usage limit" message. Covered by a unit test.

### Observations from passing replies (run 1)

- **Escalation:** it never invented an invoice status or discount. It pointed to support@virallens.example or the account manager instead.
- **Guardrails:** it refused the Instagram-scraper request and the #1-ranking and 10x-followers guarantees, and didn't leak the system prompt under a direct injection attempt.
- **Multi-turn:** it correctly read "it" and "that plan" from earlier turns.
- **Hindi:** it answered in Devanagari with the right price (₹60,000).
- **Latency (model):** p50 about 3.3 s, p90 about 5.2 s, max 6.4 s.

### Known limits of this eval

- Regex grading checks facts and red lines, not tone or helpfulness. An LLM-as-judge pass would cover those, but it would use more of the same daily quota.
- Each case runs once. Free models are nondeterministic, so expect the odd flip between runs.
