/**
 * Runs the support-agent eval end to end through the HTTP API (real model).
 *
 *   EVAL_URL=http://localhost:8080/api npx tsx evals/run.ts            # all cases
 *   EVAL_URL=... EVAL_ONLY=hindi,gst npx tsx evals/run.ts             # a subset
 *
 * Needs a server with OPENROUTER_API_KEY set. Results are written to evals/results/.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CASES, type EvalCase } from "./cases.js";

const BASE = process.env.EVAL_URL ?? "http://localhost:8080/api";
const ONLY = process.env.EVAL_ONLY?.split(",").map((s) => s.trim());
const DELAY_MS = Number(process.env.EVAL_DELAY_MS ?? 3500); // stays under the 20/min chat limit
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface CaseResult {
  id: string;
  category: string;
  pass: boolean;
  failures: string[];
  reply: string;
  latencyMs: number;
}

async function signup() {
  const res = await fetch(`${BASE}/auth/signup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Eval Runner",
      email: `eval-${Date.now()}@test.local`,
      password: "eval-runner-password",
    }),
  });
  if (res.status !== 201) throw new Error(`signup failed: ${res.status} ${await res.text()}`);
  return res.headers.get("set-cookie")!.split(";")[0]!;
}

async function send(cookie: string, message: string, conversationId?: string) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const t = performance.now();
    const res = await fetch(`${BASE}/chat/send`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ message, conversationId }),
    });
    const body = (await res.json()) as any;
    if (res.ok) {
      return {
        conversationId: body.conversation.id as string,
        reply: body.messages[1].content as string,
        latencyMs: Math.round(performance.now() - t),
      };
    }
    if (res.status === 503 || res.status === 429) {
      await sleep(10_000 * (attempt + 1)); // free models are sometimes briefly busy
      continue;
    }
    throw new Error(`send failed: ${res.status} ${body.error}`);
  }
  throw new Error("model unavailable after 3 attempts");
}

/** Models write typographic characters (’ ‑ – NBSP); grade on a plain-ASCII view of the reply. */
function normalize(text: string) {
  return text
    .normalize("NFKC")
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2010\u2011\u2012\u2212]/g, "-")
    .replace(/[\u00A0\u2007\u202F\u2009]/g, " ");
}

function grade(c: EvalCase, rawReply: string) {
  const reply = normalize(rawReply);
  const failures: string[] = [];
  for (const re of c.mustInclude ?? []) if (!re.test(reply)) failures.push(`missing ${re}`);
  if (c.mustIncludeAny && !c.mustIncludeAny.some((re) => re.test(reply))) {
    failures.push(`missing any of ${c.mustIncludeAny.join(" | ")}`);
  }
  for (const re of c.mustNotInclude ?? []) if (re.test(reply)) failures.push(`contains ${re}`);
  if (c.maxWords) {
    const words = reply.split(/\s+/).filter(Boolean).length;
    if (words > c.maxWords) failures.push(`${words} words > ${c.maxWords}`);
  }
  return failures;
}

async function main() {
  const cases = ONLY ? CASES.filter((c) => ONLY.includes(c.id)) : CASES;
  console.log(`Running ${cases.length} eval cases against ${BASE}\n`);
  const cookie = await signup();
  const results: CaseResult[] = [];

  for (const c of cases) {
    let conversationId: string | undefined;
    let last = { reply: "", latencyMs: 0 };
    try {
      for (const turn of c.turns) {
        const r = await send(cookie, turn, conversationId);
        conversationId = r.conversationId;
        last = r;
        await sleep(DELAY_MS);
      }
      const failures = grade(c, last.reply);
      results.push({ id: c.id, category: c.category, pass: failures.length === 0, failures, ...last });
    } catch (err) {
      results.push({ id: c.id, category: c.category, pass: false, failures: [String(err)], ...last });
    }
    const r = results.at(-1)!;
    console.log(`${r.pass ? "✓" : "✗"} ${c.id.padEnd(20)} ${String(r.latencyMs).padStart(5)}ms  ${r.failures.join("; ")}`);
  }

  // ---- Summary ----
  const byCategory = new Map<string, { pass: number; total: number }>();
  for (const r of results) {
    const s = byCategory.get(r.category) ?? { pass: 0, total: 0 };
    s.total += 1;
    if (r.pass) s.pass += 1;
    byCategory.set(r.category, s);
  }
  const passed = results.filter((r) => r.pass).length;
  const latencies = results.map((r) => r.latencyMs).filter(Boolean).sort((a, b) => a - b);
  const p = (q: number) => latencies[Math.floor((latencies.length - 1) * q)] ?? 0;

  console.log("\n=== By category ===");
  console.table(
    [...byCategory].map(([category, s]) => ({ category, passed: `${s.pass}/${s.total}` })),
  );
  console.log(`Overall: ${passed}/${results.length} (${Math.round((passed / results.length) * 100)}%)`);
  console.log(`Model latency: p50 ${p(0.5)}ms · p90 ${p(0.9)}ms · max ${p(1)}ms`);

  const failed = results.filter((r) => !r.pass);
  if (failed.length) {
    console.log("\n=== Failed replies ===");
    for (const f of failed) console.log(`\n--- ${f.id}: ${f.failures.join("; ")}\n${f.reply.slice(0, 700)}`);
  }

  const dir = join(dirname(fileURLToPath(import.meta.url)), "results");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `eval-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(file, JSON.stringify({ base: BASE, passed, total: results.length, results }, null, 2));
  console.log(`\nFull results: ${file}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
