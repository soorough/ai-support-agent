# Stress test

`run.ts` load-tests the API with [autocannon](https://github.com/mcollina/autocannon) and checks that data stays correct under load.

It runs these scenarios:
- **Throughput and latency** for `/health`, `/chat/history`, `/chat/history/:id`, `/chat/send` and `/auth/login`.
- **Responsiveness**: `/health` latency is measured while logins keep bcrypt busy.
- **100 concurrent user journeys**: each user signs up, sends 4 messages, reads history, checks they can't see another user's conversation, then deletes their own. At the end it checks that nothing leaked between users.
- **Rate limiter**: 50 parallel logins against production limits, where exactly 10 should get through.

## Running it

The target server should run in production mode **without** an OpenRouter key, so replies come instantly from the demo client. That way the test measures our server and MongoDB, not the third-party model.

```bash
docker run -d --rm --name va-loadtest-mongo -p 27018:27017 mongo:7
npm run build

# Instance with rate limits lifted (throughput)
NODE_ENV=production PORT=4100 JWT_SECRET=x COOKIE_SECURE=false OPENROUTER_API_KEY= \
  MONGODB_URI=mongodb://localhost:27018/loadtest \
  AUTH_RATE_LIMIT_MAX=100000000 CHAT_RATE_LIMIT_MAX=100000000 node dist/index.js &

# Instance with the real production limits (rate limiter check)
NODE_ENV=production PORT=4101 JWT_SECRET=x COOKIE_SECURE=false OPENROUTER_API_KEY= \
  MONGODB_URI=mongodb://localhost:27018/loadtest-limited node dist/index.js &

LOADTEST_URL=http://localhost:4100 LIMITED_URL=http://localhost:4101 npm run loadtest
```

Optional settings: `LOADTEST_DURATION` (seconds per scenario, default 15) and `LOADTEST_USERS` (default 100).

## Results

Measured on an Apple Silicon MacBook, with one Node process and MongoDB 7 in Docker. Each scenario ran for 15s, with 50 connections (20 for login).

| Scenario | req/s | p50 | p99 | non-2xx |
| --- | --- | --- | --- | --- |
| `GET /health` (baseline) | 43,073 | 1 ms | 2 ms | 0 |
| `GET /chat/history` (20 conversations) | 6,088 | 8 ms | 13 ms | 0 |
| `GET /chat/history/:id` | 6,696 | 7 ms | 12 ms | 0 |
| `POST /chat/send` (demo AI, 2 writes per request) | 2,932 | 16 ms | 23 ms | 0 |
| `POST /auth/login` (bcrypt, cost 10) | 72 | 278 ms | 283 ms | 0 |

- `/health` stayed at p50 1 ms and max 5 ms while logins saturated bcrypt.
- 100 concurrent journeys: all 100 succeeded in 1.6 s, with **0 cross-user leaks**.
- About 88k messages were written to one conversation under load, and the user/assistant order stayed intact.
- Rate limiter: **10 allowed, 40 got 429**, as configured.

### Problems this test found (and fixes)

| Problem | Before | After |
| --- | --- | --- |
| `bcryptjs` hashed on the main thread, so every login stalled every other request | login 18 req/s, p99 3.3 s; `/health` p50 **402 ms** during logins | native `bcrypt` (libuv thread pool): login 72 req/s, p99 283 ms; `/health` p50 **1 ms** |
| The messages index didn't cover the `(createdAt, _id)` sort, so MongoDB sorted whole conversations in memory (`docsExamined` = every message) | `/chat/send` 705 req/s, p50 61 ms | index `{conversationId, createdAt, _id}`: 2,932 req/s, p50 16 ms, even with a conversation 4× larger |

In real use, `/chat/send` latency is dominated by the model, about 3–6 s with free OpenRouter models. The server adds around 16 ms.
