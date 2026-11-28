import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import type { Express } from "express";
import { createApp } from "../src/app.js";
import { loadConfig, type AppConfig } from "../src/config.js";
import { AiUnavailableError, type AiClient, type ChatMessage } from "../src/ai/types.js";

/** Fake AI client: records every prompt and replies predictably. */
function createFakeAi() {
  const calls: ChatMessage[][] = [];
  let failNext = false;
  const client: AiClient = {
    async reply(messages) {
      calls.push(messages);
      if (failNext) {
        failNext = false;
        throw new AiUnavailableError();
      }
      const last = messages[messages.length - 1]!;
      return `echo: ${last.content}`;
    },
  };
  return {
    client,
    calls,
    failOnce() {
      failNext = true;
    },
  };
}

let mongo: MongoMemoryServer;
let config: AppConfig;
let fakeAi: ReturnType<typeof createFakeAi>;
let app: Express;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  config = loadConfig({ NODE_ENV: "test" });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  await mongoose.connection.db!.dropDatabase();
  fakeAi = createFakeAi();
  app = createApp({ config, ai: fakeAi.client });
});

let counter = 0;
async function signUp(overrides: Partial<{ name: string; email: string; password: string }> = {}) {
  counter += 1;
  const agent = request.agent(app);
  const body = {
    name: "Test User",
    email: `user${counter}@example.com`,
    password: "correct-horse",
    ...overrides,
  };
  const res = await agent.post("/auth/signup").send(body);
  expect(res.status).toBe(201);
  return { agent, body, user: res.body.user as { id: string; email: string } };
}

describe("auth", () => {
  it("signs up, sets an httpOnly cookie and never returns the password hash", async () => {
    const res = await request(app)
      .post("/auth/signup")
      .send({ name: "Asha", email: "Asha@Example.com", password: "supersecret" });

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ name: "Asha", email: "asha@example.com" });
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
    const cookie = String(res.headers["set-cookie"]);
    expect(cookie).toMatch(/va_token=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  it("rejects invalid signup input with a readable message", async () => {
    const res = await request(app)
      .post("/auth/signup")
      .send({ name: "A", email: "a@b.co", password: "short" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/at least 8 characters/);
  });

  it("rejects a duplicate email", async () => {
    const { body } = await signUp();
    const res = await request(app).post("/auth/signup").send(body);
    expect(res.status).toBe(409);
  });

  it("logs in with correct credentials and rejects wrong ones", async () => {
    const { body } = await signUp();

    const bad = await request(app)
      .post("/auth/login")
      .send({ email: body.email, password: "wrong-password" });
    expect(bad.status).toBe(401);

    const unknown = await request(app)
      .post("/auth/login")
      .send({ email: "nobody@example.com", password: "whatever1" });
    expect(unknown.status).toBe(401);
    expect(unknown.body.error).toBe(bad.body.error);

    const agent = request.agent(app);
    const good = await agent.post("/auth/login").send({ email: body.email, password: body.password });
    expect(good.status).toBe(200);
    const me = await agent.get("/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(body.email);
  });

  it("logout clears the session", async () => {
    const { agent } = await signUp();
    expect((await agent.get("/auth/me")).status).toBe(200);

    const out = await agent.post("/auth/logout");
    expect(out.status).toBe(204);
    expect((await agent.get("/auth/me")).status).toBe(401);
  });

  it("rejects a tampered token", async () => {
    const res = await request(app).get("/auth/me").set("Cookie", "va_token=not.a.real.jwt");
    expect(res.status).toBe(401);
  });

  it("rate-limits auth endpoints", async () => {
    const strict = loadConfig({ NODE_ENV: "test", AUTH_RATE_LIMIT_MAX: "2" });
    const limited = createApp({ config: strict, ai: fakeAi.client });
    const attempt = () =>
      request(limited).post("/auth/login").send({ email: "x@example.com", password: "nope" });

    expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(401);
    const third = await attempt();
    expect(third.status).toBe(429);
    expect(third.body.error).toMatch(/too many/i);
  });

  it("rate-limits by a configured client IP header", async () => {
    const strict = loadConfig({
      NODE_ENV: "test",
      AUTH_RATE_LIMIT_MAX: "1",
      CLIENT_IP_HEADER: "X-Vercel-Forwarded-For",
    });
    const limited = createApp({ config: strict, ai: fakeAi.client });
    const attempt = (ip: string) =>
      request(limited)
        .post("/auth/login")
        .set("x-vercel-forwarded-for", ip)
        .send({ email: "x@example.com", password: "nope" });

    expect((await attempt("203.0.113.1")).status).toBe(401);
    expect((await attempt("203.0.113.1")).status).toBe(429);
    // A different client behind the same proxy has its own budget.
    expect((await attempt("203.0.113.2")).status).toBe(401);
  });
});

describe("protected routes", () => {
  it.each([
    ["post", "/chat/send"],
    ["get", "/chat/history"],
    ["get", "/chat/history/507f1f77bcf86cd799439011"],
    ["delete", "/chat/history/507f1f77bcf86cd799439011"],
    ["get", "/auth/me"],
  ] as const)("%s %s requires authentication", async (method, path) => {
    const res = await request(app)[method](path).send({ message: "hi" });
    expect(res.status).toBe(401);
  });
});

describe("chat", () => {
  it("starts a new conversation, stores both messages and returns the AI reply", async () => {
    const { agent } = await signUp();

    const res = await agent.post("/chat/send").send({ message: "  How much is the Growth plan?  " });

    expect(res.status).toBe(201);
    expect(res.body.conversation.title).toBe("How much is the Growth plan?");
    expect(res.body.messages).toHaveLength(2);
    expect(res.body.messages[0]).toMatchObject({ role: "user", content: "How much is the Growth plan?" });
    expect(res.body.messages[1]).toMatchObject({
      role: "assistant",
      content: "echo: How much is the Growth plan?",
    });

    const history = await agent.get(`/chat/history/${res.body.conversation.id}`);
    expect(history.status).toBe(200);
    expect(history.body.messages.map((m: { role: string }) => m.role)).toEqual(["user", "assistant"]);
  });

  it("sends the system prompt and prior turns to the AI when continuing a conversation", async () => {
    const { agent } = await signUp();
    const first = await agent.post("/chat/send").send({ message: "Hi" });
    const id = first.body.conversation.id;

    const second = await agent.post("/chat/send").send({ message: "Tell me about SEO", conversationId: id });
    expect(second.status).toBe(200);

    const prompt = fakeAi.calls.at(-1)!;
    expect(prompt[0]!.role).toBe("system");
    expect(prompt[0]!.content).toMatch(/Virallens/);
    expect(prompt.slice(1)).toEqual([
      { role: "user", content: "Hi" },
      { role: "assistant", content: "echo: Hi" },
      { role: "user", content: "Tell me about SEO" },
    ]);
  });

  it("only sends the most recent messages to the AI", async () => {
    const small = loadConfig({ NODE_ENV: "test" });
    small.historyWindow = 4;
    app = createApp({ config: small, ai: fakeAi.client });
    const { agent } = await signUp();

    const first = await agent.post("/chat/send").send({ message: "m1" });
    const id = first.body.conversation.id;
    for (const m of ["m2", "m3"]) {
      await agent.post("/chat/send").send({ message: m, conversationId: id });
    }

    const prompt = fakeAi.calls.at(-1)!;
    // system prompt + 4 most recent messages (3 stored + the new one)
    expect(prompt).toHaveLength(5);
    expect(prompt.slice(1).map((m) => m.content)).toEqual(["echo: m1", "m2", "echo: m2", "m3"]);
  });

  it("stores nothing and returns 503 when the AI is unavailable", async () => {
    const { agent } = await signUp();
    fakeAi.failOnce();

    const res = await agent.post("/chat/send").send({ message: "Hello?" });
    expect(res.status).toBe(503);
    expect(res.body.error).toMatch(/unavailable/i);

    const history = await agent.get("/chat/history");
    expect(history.body.conversations).toEqual([]);
  });

  it("rejects empty messages", async () => {
    const { agent } = await signUp();
    const res = await agent.post("/chat/send").send({ message: "   " });
    expect(res.status).toBe(400);
    expect(fakeAi.calls).toHaveLength(0);
  });

  it("lists conversations newest first", async () => {
    const { agent } = await signUp();
    const a = await agent.post("/chat/send").send({ message: "first topic" });
    await agent.post("/chat/send").send({ message: "second topic" });
    // Continuing the first conversation moves it back to the top.
    await agent.post("/chat/send").send({ message: "more", conversationId: a.body.conversation.id });

    const res = await agent.get("/chat/history");
    expect(res.body.conversations.map((c: { title: string }) => c.title)).toEqual([
      "first topic",
      "second topic",
    ]);
  });

  it("deletes a conversation and its messages", async () => {
    const { agent } = await signUp();
    const sent = await agent.post("/chat/send").send({ message: "delete me" });
    const id = sent.body.conversation.id;

    expect((await agent.delete(`/chat/history/${id}`)).status).toBe(204);
    expect((await agent.get(`/chat/history/${id}`)).status).toBe(404);
    expect((await agent.get("/chat/history")).body.conversations).toEqual([]);
  });

  it("keeps each user's history private", async () => {
    const alice = await signUp();
    const bob = await signUp();

    const sent = await alice.agent.post("/chat/send").send({ message: "Alice's secret question" });
    const aliceConvo = sent.body.conversation.id;

    expect((await bob.agent.get("/chat/history")).body.conversations).toEqual([]);
    expect((await bob.agent.get(`/chat/history/${aliceConvo}`)).status).toBe(404);
    expect((await bob.agent.delete(`/chat/history/${aliceConvo}`)).status).toBe(404);
    const hijack = await bob.agent
      .post("/chat/send")
      .send({ message: "let me in", conversationId: aliceConvo });
    expect(hijack.status).toBe(404);

    // Alice's conversation is untouched.
    const own = await alice.agent.get(`/chat/history/${aliceConvo}`);
    expect(own.body.messages).toHaveLength(2);
  });

  it("returns 404 for a malformed conversation id", async () => {
    const { agent } = await signUp();
    expect((await agent.get("/chat/history/not-an-id")).status).toBe(404);
  });
});
