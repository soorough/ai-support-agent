# Virallens Assist — Minimal AI Customer Support Agent

A full-stack AI customer support chat app, built as a take-home challenge for **Virallens**. Users sign up, chat with an AI support assistant that knows about a digital marketing agency's services, and come back to their past conversations later.

> **Live demo:** https://virallens-assist.vercel.app  ·  **API:** https://api-production-e473c0fe.up.railway.app/health
>
> Take-home demo built for Virallens. Not an official Virallens product. The knowledge base (pricing, policies) is **sample content** written for this demo.

## Features

**Required**
- **JWT auth**: signup, login, logout. Passwords hashed with bcrypt. Protected API routes and protected client routes.
- **Chat**: text input, AI replies (rendered as markdown), and history stored in MongoDB, scoped to each user.
- **Past conversations**: a sidebar groups chats by date, with a "New chat" button and delete.
- **AI via OpenRouter**: free models, called only from the server so the API key never reaches the browser.
- **Docker**: `docker compose up` runs MongoDB, the API and the frontend.

**Bonus**
- **Typing indicator** while the assistant is replying.
- **Rate limiting** (`express-rate-limit`): login and signup are limited per IP, chat per user.
- **Environment switching**: `development`, `production` and `test` config profiles, each overridable by environment variables.

**Extras**
- Automatic fallback across several free models when one is rate-limited.
- **Offline assistant**: with no API key, the app still runs. It answers common questions (pricing, services, onboarding, refunds, billing, reports) from the knowledge base and hands everything else to the team, in character.
- 38 tests (Vitest + Supertest + in-memory MongoDB), a **stress test** and an **AI quality eval**. See [Testing, stress test and eval](#testing-stress-test-and-eval).
- **Calm, editorial UI**: warm palette with a teal accent, serif replies that stream in word by word, a shimmering "Thinking…" state with an animated lens logo, a time-of-day greeting, a collapsible sidebar, light/dark/system themes and a mobile slide-over.

## Tech stack

| Layer | Tech |
| --- | --- |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS v4, React Router, Axios |
| Backend | Node.js, Express 5, TypeScript, Mongoose, Zod |
| Database | MongoDB (local container in Docker; Railway MongoDB in the live demo, Atlas works the same via `MONGODB_URI`) |
| Auth | JWT in an httpOnly cookie + bcrypt |
| AI | OpenRouter (free models, e.g. Gemma 4 / Nemotron) |
| Hosting | Vercel (client) + Railway (API) |

## Quick start (Docker)

```bash
git clone https://github.com/soorough/ai-support-agent.git
cd ai-support-agent

# Optional: add your OpenRouter key for real AI replies (otherwise the offline FAQ assistant answers)
cp server/.env.example server/.env   # then set OPENROUTER_API_KEY

docker compose up --build
```

Open **http://localhost:8080**, create an account and start chatting.

You can get a free OpenRouter key at https://openrouter.ai/keys.

## Local development (without Docker)

You need Node 20+ and a MongoDB instance (local or Atlas).

```bash
# 1. API — http://localhost:4000
cd server
cp .env.example .env        # set MONGODB_URI, OPENROUTER_API_KEY
npm install
npm run dev

# 2. Client — http://localhost:5173 (forwards /api to the API)
cd ../client
cp .env.example .env
npm install
npm run dev
```

Need a quick local MongoDB? Run `docker run -d -p 27017:27017 mongo:7`.

### Scripts

| Location | Command | What it does |
| --- | --- | --- |
| `server/` | `npm run dev` | API with hot reload (tsx) |
| `server/` | `npm test` | API and AI-client test suite |
| `server/` | `npm run loadtest` | Stress test (see `server/loadtest/README.md`) |
| `server/` | `npm run eval` | AI quality eval against a running server (see `server/evals/README.md`) |
| `server/` | `npm run build && npm start` | Production build |
| `client/` | `npm run dev` | Vite dev server |
| `client/` | `npm run build` | Typecheck + production build |

## Environment variables

### `server/.env`

| Variable | Required | Description |
| --- | --- | --- |
| `NODE_ENV` | | `development` (default), `production` or `test`. Selects a config profile. |
| `PORT` | | Default `4000` |
| `MONGODB_URI` | prod | MongoDB connection string |
| `JWT_SECRET` | prod | Secret for signing JWTs (`openssl rand -hex 32`) |
| `OPENROUTER_API_KEY` | | OpenRouter key. If unset, the offline FAQ assistant answers instead. |
| `OPENROUTER_MODEL` | | Comma-separated models, tried in order |
| `APP_URL` | | Public frontend URL (sent to OpenRouter as the referer) |
| `COOKIE_SECURE` | | Override the cookie `Secure` flag (default `true` in production) |
| `TRUST_PROXY` | | Number of trusted proxy hops, so rate limiting sees the real client IP |
| `CLIENT_IP_HEADER` | | Header carrying the real client IP when a proxy doesn't set `X-Forwarded-For` (`x-vercel-forwarded-for` behind Vercel rewrites) |
| `AUTH_RATE_LIMIT_MAX` / `CHAT_RATE_LIMIT_MAX` | | Override rate limits |

### `client/.env`

| Variable | Description |
| --- | --- |
| `VITE_DEV_API_TARGET` | Where the Vite dev server forwards `/api` (default `http://localhost:4000`) |
| `VITE_API_BASE_URL` | Optional; defaults to same-origin `/api` |

### Config profiles

| | development | production | test |
| --- | --- | --- | --- |
| Secure cookie | no | yes | no |
| Auth rate limit (per IP / 15 min) | 100 | 10 | off |
| Chat rate limit (per user / min) | 60 | 20 | off |
| Request logging | on | on | off |
| `JWT_SECRET` / `MONGODB_URI` | defaults provided | **required** (fails fast) | in-memory |

## API

Every endpoint returns JSON. Errors look like `{ "error": "message" }`.

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/auth/signup` | | `{ name, email, password }` → `201 { user }` and sets the session cookie |
| `POST` | `/auth/login` | | `{ email, password }` → `{ user }` and sets the session cookie |
| `POST` | `/auth/logout` | | Clears the session cookie → `204` |
| `GET` | `/auth/me` | ✓ | The current user (restores the session on page load) |
| `POST` | `/chat/send` | ✓ | `{ message, conversationId? }` → `{ conversation, messages: [user, assistant] }`. With no `conversationId`, starts a new conversation (`201`). |
| `GET` | `/chat/history` | ✓ | The user's conversations, newest first |
| `GET` | `/chat/history/:id` | ✓ | One conversation with all its messages |
| `DELETE` | `/chat/history/:id` | ✓ | Deletes a conversation and its messages → `204` |
| `GET` | `/health` | | Health check |

In Docker and on Vercel, the browser calls these under `/api/*` on the same origin, and the proxy strips the prefix.

## Testing, stress test and eval

| Layer | What it checks | Result |
| --- | --- | --- |
| **Tests** (`npm test`) | 22 API tests (auth, protected routes, rate limits, chat, history window, AI failure, deletion, cross-user isolation) plus 8 tests for the OpenRouter fallback, retry, truncation and daily-quota handling, and 8 for the offline assistant | 38/38 passing |
| **Stress test** ([`server/loadtest`](server/loadtest/README.md)) | Throughput and latency per endpoint, server responsiveness during bcrypt load, 100 concurrent user journeys with leak checks, rate-limiter accuracy | `/chat/send` 2,932 req/s at p50 16 ms; 0 errors; 0 cross-user leaks |
| **Eval** ([`server/evals`](server/evals/README.md)) | 28 graded support conversations: knowledge accuracy, escalation, guardrails (guarantees, off-topic, prompt injection), multi-turn context, Hindi, conciseness | 27/28 on run 1 once the grader was fixed; 12/12 on run 2 before the free daily quota ran out |

The stress test and eval each found real problems, now fixed. They're written up in those two READMEs.

## Design decisions

- **Token storage: an httpOnly cookie, not localStorage.** The JWT is set by the server as an `httpOnly`, `SameSite=Lax` cookie (also `Secure` in production). Page JavaScript can never read it, so an XSS bug can't steal the session. The frontend also calls the API on the **same origin** through a proxy (Vite in dev, nginx in Docker, Vercel rewrites in production). That keeps the cookie first-party and removes any need for CORS.
- **User-scoped data.** Every conversation and message query filters by the signed-in user's ID. Requesting another user's conversation returns `404` (not `403`), so it doesn't even confirm the conversation exists. A test covers this.
- **No orphaned messages.** `/chat/send` calls the model *before* saving anything. If the AI fails, the API returns `503`, nothing is stored, and the client puts the unsent text back in the input so the user can retry.
- **Bounded context.** The model gets the system prompt plus the last 20 messages of the conversation. That keeps long chats within free-model limits.
- **Support behaviour.** The system prompt holds a short knowledge base and rules: stay on topic, never invent prices or guarantees, and pass anything unknown to a human contact.
- **Testable seam.** `createApp({ config, ai })` takes its dependencies as arguments. Tests use the real Express app and a real (in-memory) MongoDB, with a fake AI client that records what it was sent.
- **Login timing.** A failed login does a bcrypt compare even when the email doesn't exist, and returns the same error either way. Response time doesn't reveal which emails are registered.

## Project structure

```
.
├── client/                 # React + Vite frontend
│   ├── src/
│   │   ├── api/            # axios instance + typed API calls
│   │   ├── auth/           # AuthContext (session state)
│   │   ├── components/     # Sidebar, MessageBubble, Composer, TypingIndicator, route guards
│   │   └── pages/          # Login, Signup, Chat
│   ├── nginx.conf          # serves the SPA + proxies /api in Docker
│   ├── vercel.json         # SPA fallback + /api rewrite to Railway
│   └── Dockerfile
├── server/                 # Express API
│   ├── src/
│   │   ├── ai/             # AiClient interface, OpenRouter client, demo client, system prompt
│   │   ├── middleware/     # auth (JWT cookie), rate limiting, errors
│   │   ├── models/         # User, Conversation, Message
│   │   ├── routes/         # /auth, /chat
│   │   ├── app.ts          # createApp({ config, ai })
│   │   ├── config.ts       # environment profiles
│   │   └── index.ts        # entrypoint
│   ├── test/               # API tests
│   └── Dockerfile
└── docker-compose.yml
```

## Deployment

The live demo runs as **Vercel (client) → Railway (API + MongoDB)**:

```
browser ──► virallens-assist.vercel.app ──/api/*──► Railway "api" service ──► Railway MongoDB
            (static SPA + rewrite)                 (server/Dockerfile)
```

**API on Railway**
1. Create a project with a **MongoDB** service and an **api** service whose root directory is `server/` (it builds `server/Dockerfile`).
2. Set these variables on the api service:
   `NODE_ENV=production`, `MONGODB_URI=${{MongoDB.MONGO_URL}}`, `JWT_SECRET`, `OPENROUTER_API_KEY`, `TRUST_PROXY=2`, `CLIENT_IP_HEADER=x-vercel-forwarded-for`.
3. Generate a public domain.

To use **MongoDB Atlas** instead, create a free M0 cluster, allow `0.0.0.0/0`, and set `MONGODB_URI` to the Atlas connection string.

**Client on Vercel**
1. Import the repo with `client/` as the root directory (Vite preset).
2. `client/vercel.json` forwards `/api/:path*` to the Railway API, so the browser only ever talks to one origin and the auth cookie stays first-party.

**Known trade-off:** the per-IP auth rate limit trusts `x-vercel-forwarded-for`. Someone calling the Railway URL directly could forge that header to get around the per-IP limit. Chat limits are per user and unaffected. A production setup would lock the API to only accept traffic from the frontend.
