/**
 * Stress test for the Virallens Assist API.
 *
 * Point it at a server running with NODE_ENV=production, high rate limits and
 * no OPENROUTER_API_KEY (instant demo replies), so we measure our own server and
 * database rather than the third-party model. See loadtest/README.md.
 *
 *   LOADTEST_URL=http://localhost:4100 LIMITED_URL=http://localhost:4101 npx tsx loadtest/run.ts
 */
import autocannon from "autocannon";
import { monitorEventLoopDelay } from "node:perf_hooks";

const BASE = process.env.LOADTEST_URL ?? "http://localhost:4100";
/** Optional second instance with the real production rate limits. */
const LIMITED = process.env.LIMITED_URL;
const DURATION = Number(process.env.LOADTEST_DURATION ?? 15);

type Result = autocannon.Result;
const rows: Record<string, string | number>[] = [];

function uid() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

async function signup(base = BASE) {
  const email = `load-${uid()}@test.local`;
  const password = "load-test-password";
  const res = await fetch(`${base}/auth/signup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Load Tester", email, password }),
  });
  if (res.status !== 201) throw new Error(`signup failed: ${res.status} ${await res.text()}`);
  const cookie = res.headers.get("set-cookie")!.split(";")[0]!;
  const { user } = (await res.json()) as { user: { id: string } };
  return { email, password, cookie, userId: user.id };
}

async function api(path: string, cookie: string, init: RequestInit = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { "content-type": "application/json", cookie, ...(init.headers ?? {}) },
  });
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  return { status: res.status, body: body as any };
}

function run(title: string, opts: autocannon.Options): Promise<Result> {
  return new Promise((resolve, reject) => {
    autocannon({ duration: DURATION, ...opts }, (err, result) => {
      if (err) return reject(err);
      const non2xx = result.non2xx;
      rows.push({
        scenario: title,
        conns: opts.connections ?? 10,
        "req/s": Math.round(result.requests.average),
        "p50 ms": result.latency.p50,
        "p97.5 ms": result.latency.p97_5,
        "p99 ms": result.latency.p99,
        "max ms": result.latency.max,
        requests: result.requests.total,
        "non-2xx": non2xx,
        errors: result.errors + result.timeouts,
      });
      resolve(result);
    });
  });
}

async function healthProbeDuring<T>(work: () => Promise<T>) {
  // Measures how responsive the server stays (e.g. while bcrypt is busy) from the outside.
  const samples: number[] = [];
  let running = true;
  const probe = (async () => {
    while (running) {
      const t = performance.now();
      await fetch(`${BASE}/health`).catch(() => undefined);
      samples.push(performance.now() - t);
      await new Promise((r) => setTimeout(r, 100));
    }
  })();
  const result = await work();
  running = false;
  await probe;
  samples.sort((a, b) => a - b);
  const pct = (p: number) => Math.round(samples[Math.floor((samples.length - 1) * p)] ?? 0);
  return { result, health: { p50: pct(0.5), p95: pct(0.95), max: pct(1), n: samples.length } };
}

async function main() {
  const loop = monitorEventLoopDelay();
  loop.enable();
  console.log(`Target: ${BASE}  ·  ${DURATION}s per scenario\n`);

  const health = await fetch(`${BASE}/health`).then((r) => r.json()).catch(() => null);
  if (health?.status !== "ok") throw new Error(`Server not reachable at ${BASE}`);

  // ---- Setup: one user with 20 conversations (realistic sidebar) ----
  const seed = await signup();
  for (let i = 0; i < 20; i++) {
    const r = await api("/chat/send", seed.cookie, {
      method: "POST",
      body: JSON.stringify({ message: `Seed question ${i}` }),
    });
    if (r.status !== 201) throw new Error(`seed failed ${r.status}`);
  }
  const anyConversation = (await api("/chat/history", seed.cookie)).body.conversations[0].id as string;

  // ---- 1. Baseline ----
  console.log("1/6 baseline /health");
  await run("GET /health (baseline)", { url: `${BASE}/health`, connections: 50 });

  // ---- 2. Read path ----
  console.log("2/6 GET /chat/history");
  await run("GET /chat/history (20 convos)", {
    url: `${BASE}/chat/history`,
    connections: 50,
    headers: { cookie: seed.cookie },
  });
  await run("GET /chat/history/:id", {
    url: `${BASE}/chat/history/${anyConversation}`,
    connections: 50,
    headers: { cookie: seed.cookie },
  });

  // ---- 3. Write path: every request stores 2 messages + continues one conversation ----
  console.log("3/6 POST /chat/send");
  const writer = await signup();
  const first = await api("/chat/send", writer.cookie, {
    method: "POST",
    body: JSON.stringify({ message: "start" }),
  });
  await run("POST /chat/send (demo AI)", {
    url: `${BASE}/chat/send`,
    method: "POST",
    connections: 50,
    headers: { cookie: writer.cookie, "content-type": "application/json" },
    body: JSON.stringify({ message: "How do I upgrade my plan?", conversationId: first.body.conversation.id }),
  });
  const thread = await api(`/chat/history/${first.body.conversation.id}`, writer.cookie);
  const roles: string[] = thread.body.messages.map((m: { role: string }) => m.role);
  const alternates = roles.every((r, i) => r === (i % 2 === 0 ? "user" : "assistant"));

  // ---- 4. Auth path: bcrypt is CPU-bound ----
  console.log("4/6 POST /auth/login (bcrypt) + responsiveness probe");
  const { health: probe } = await healthProbeDuring(() =>
    run("POST /auth/login (bcrypt)", {
      url: `${BASE}/auth/login`,
      method: "POST",
      connections: 20,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: seed.email, password: seed.password }),
    }),
  );

  // ---- 5. Concurrent user journeys + data-isolation check ----
  const USERS = Number(process.env.LOADTEST_USERS ?? 100);
  console.log(`5/6 ${USERS} concurrent user journeys`);
  const journeyStart = performance.now();
  const journeys = await Promise.allSettled(
    Array.from({ length: USERS }, async (_, n) => {
      const u = await signup();
      const marker = `secret-${n}-${uid()}`;
      const a = await api("/chat/send", u.cookie, {
        method: "POST",
        body: JSON.stringify({ message: `My code is ${marker}` }),
      });
      if (a.status !== 201) throw new Error(`send1 ${a.status}`);
      const cid = a.body.conversation.id;
      for (let i = 0; i < 3; i++) {
        const r = await api("/chat/send", u.cookie, {
          method: "POST",
          body: JSON.stringify({ message: `follow-up ${i}`, conversationId: cid }),
        });
        if (r.status !== 200) throw new Error(`followup ${r.status}`);
      }
      const list = await api("/chat/history", u.cookie);
      const msgs = await api(`/chat/history/${cid}`, u.cookie);
      if (list.body.conversations.length !== 1) throw new Error("wrong conversation count");
      if (msgs.body.messages.length !== 8) throw new Error(`expected 8 messages, got ${msgs.body.messages.length}`);
      // Must not be able to read the seed user's conversation.
      const peek = await api(`/chat/history/${anyConversation}`, u.cookie);
      if (peek.status !== 404) throw new Error(`cross-user read returned ${peek.status}`);
      const del = await api(`/chat/history/${cid}`, u.cookie, { method: "DELETE" });
      if (del.status !== 204) throw new Error(`delete ${del.status}`);
      return marker;
    }),
  );
  const journeyMs = Math.round(performance.now() - journeyStart);
  const failed = journeys.filter((j) => j.status === "rejected") as PromiseRejectedResult[];
  // The seed user's history must contain none of the other users' secrets.
  const seedConvos = (await api("/chat/history", seed.cookie)).body.conversations as { title: string }[];
  const leaked = seedConvos.filter((c) => c.title.includes("secret-")).length;

  // ---- 6. Rate limiter correctness under concurrency ----
  let limiterLine = "skipped (set LIMITED_URL to an instance with production limits)";
  if (LIMITED) {
    console.log("6/6 rate limiter: 50 parallel logins from one IP against production limits");
    const statuses = await Promise.all(
      Array.from({ length: 50 }, () =>
        fetch(`${LIMITED}/auth/login`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: "nobody@test.local", password: "wrong-password" }),
        }).then((r) => r.status),
      ),
    );
    const allowed = statuses.filter((s) => s !== 429).length;
    limiterLine = `${allowed} allowed / ${statuses.length - allowed} rejected with 429 (limit is 10)`;
  }

  loop.disable();
  console.log("\n=== Throughput & latency ===");
  console.table(rows);
  console.log("=== Correctness under load ===");
  console.log(`- /chat/send under load: ${thread.body.messages.length} messages stored, roles alternate user/assistant: ${alternates}`);
  console.log(`- /health latency while logins hammer bcrypt: p50 ${probe.p50}ms, p95 ${probe.p95}ms, max ${probe.max}ms (${probe.n} samples)`);
  console.log(`- ${USERS} concurrent journeys (signup → 4 messages → history → isolation check → delete): ${USERS - failed.length} ok, ${failed.length} failed in ${journeyMs}ms`);
  for (const f of failed.slice(0, 5)) console.log(`    ✗ ${f.reason}`);
  console.log(`- Cross-user leaks into another user's history: ${leaked}`);
  console.log(`- Rate limiter: ${limiterLine}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
