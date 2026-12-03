# LifePilot AI

> Your Coding Journey, Guided by AI.

LifePilot AI is a full-stack MERN application that acts as a personal coding mentor for beginners. It creates a personalized learning roadmap, explains concepts in beginner-friendly English or Hinglish, debugs submitted code, provides practice challenges, tracks real progress and recommends projects worth building.

The app uses **real AI provider responses** through a multi-provider gateway and **real MongoDB data** for roadmaps, chats, scores and progress. There are no hard-coded dashboard statistics or fake AI answers.

---

## Features

- **Authentication** — registration, login, JWT sessions, hashed passwords and protected routes.
- **One-click demo logins** — the login page opens a shared learner account with a preloaded roadmap, progress and practice history, or a shared superadmin account that opens the administration workspace. Both are created automatically on first use, so the whole app can be explored without signing up or configuring an AI provider.
- **Roles and permissions** — learners, administrators and superadmins, enforced by permission checks on every administration route. Administrators get read-only oversight of users and content; superadmins can change roles, suspend accounts, manage every stored model and delete records.
- **Admin control room** — live platform metrics, a searchable/paginated user directory, account actions and an append-only audit log, all backed by real MongoDB data.
- **Full model data manager** — inspect, search and filter every stored collection: roadmaps, progress records, mentor chats, project recommendations and agent runs. Superadmins can author a roadmap once and assign it to one learner, selected learners or every active learner, then edit phases and topics, save copies as drafts, publish them, archive/activate, reset progress and delete records. Drafts stay hidden from learners until published; demo-owned content is inspectable but protected.
- **Onboarding** — collects coding level, preferred language, daily study time and learning goal.
- **AI roadmap generator** — the configured AI provider (TokenRouter by default) creates phases, topics, explanations, time estimates, exercises and mini-projects. Progress is saved per topic.
- **AI coding mentor** — multi-turn chat with saved history, beginner-friendly explanations, line-by-line help, hints before solutions and Hinglish support.
- **AI code debugger** — explains what is wrong, why it happened, how to fix it, shows corrected code and teaches prevention.
- **Practice zone** — 17 curated beginner/intermediate/advanced challenges with filters, hints, optional local attempts and explanations. Solutions stay hidden until a challenge is marked solved.
- **Progress dashboard** — real roadmap completion, pending topics, scores, streaks, daily goal, weekly activity chart and recent activity.
- **Project recommendations** — AI project ideas matched to language, level and completed roadmap topics, with features and a step-by-step plan.
- **Semi-autonomous agent** — tool calling for progress checks, next-task suggestions, project ideas, roadmap proposals and topic updates. Write actions require explicit approval.
- **Premium responsive UI** — React, Tailwind CSS, Lucide icons, purple/blue gradients, responsive sidebar and mobile layout.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, Vite, React Router, Tailwind CSS, Lucide React |
| Backend | Node.js, Express 4 |
| Database | MongoDB, Mongoose |
| AI | Multi-provider gateway: TokenRouter (default), Gemini, Grok, LinkAI, DeepSeek |
| Auth | JWT, bcryptjs |
| Validation | Zod |
| Tests | Node test runner, Supertest, mongodb-memory-server |

---

## Project structure

```text
LifePilot-AI/
├── client/                   # React + Vite frontend
│   ├── public/
│   ├── src/
│   │   ├── components/       # Reusable UI, layout and guards
│   │   ├── context/          # Auth and toast providers
│   │   ├── lib/              # API client, navigation and helpers
│   │   ├── pages/            # Landing, auth, dashboard and feature pages
│   │   ├── App.jsx
│   │   ├── index.css         # Design system and Tailwind layers
│   │   └── main.jsx
│   ├── index.html
│   ├── tailwind.config.js
│   └── vite.config.js
├── server/                   # Express REST API
│   ├── config/               # Environment, database and AI provider config
│   ├── controllers/          # Request handlers
│   ├── data/                 # Curated practice challenge content
│   ├── middleware/           # Auth, validation, errors, rate limits
│   ├── models/               # Mongoose schemas
│   ├── routes/               # API route definitions
│   ├── scripts/              # Seed and maintenance scripts
│   ├── services/             # Business logic, prompts and agent tools
│   ├── tests/                # API and utility tests
│   ├── utils/                # Shared helpers and Zod schemas
│   ├── .env.example
│   ├── app.js                # Express app factory
│   └── server.js             # Database connection and server entry
├── PLAN.md
├── package.json              # Root scripts for the whole workspace
└── README.md
```

---

## Getting started

### Prerequisites

- **Node.js 20 or newer**
- **MongoDB 7+** running locally, or a free MongoDB Atlas cluster
- **AI provider key** — optional for browsing, required for all AI features. TokenRouter is the default; direct Gemini, Grok, LinkAI and DeepSeek keys are also supported. Get a TokenRouter key at [tokenrouter.com](https://tokenrouter.com).

### 1. Install dependencies

From the project root:

```bash
npm run setup
```

This installs the root, server and client dependencies.

### 2. Configure the server

Copy the example environment file:

```bash
# macOS / Linux
cp server/.env.example server/.env

# Windows PowerShell
Copy-Item server/.env.example server/.env
```

Generate a strong JWT secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Paste it into `server/.env` as `JWT_SECRET`, then fill in your MongoDB URI and at least one AI provider key:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/lifepilot
JWT_SECRET=your-long-random-secret
JWT_EXPIRES_IN=7d

AI_PROVIDER=tokenrouter
AI_FALLBACKS=gemini,grok,linkai,deepseek
AI_TIMEOUT_MS=300000
TOKEN_ROUTER_API_KEY=your_tokenrouter_key
TOKEN_ROUTER_MODEL=deepseek/deepseek-v4.1-flash-1017-free

# Optional direct providers or fallbacks
GEMINI_API_KEY=
GROK_API_KEY=
LINK_AI_API_KEY=
LINK_AI_MODEL=
DEEPSEEK_API_KEY=

# Billing (leave gateway keys blank to run without paid checkout)
BILLING_CURRENCY=INR
TOKEN_COST_ROADMAP=5
TOKEN_COST_MENTOR=1
TOKEN_COST_DEBUGGER=2
TOKEN_COST_PROJECTS=2
TOKEN_COST_AGENT=3
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=

CLIENT_URL=http://localhost:5173
AI_RATE_LIMIT=30
```

> Never commit `server/.env`. It is excluded by `.gitignore`; only `.env.example` belongs in Git.

### 3. AI provider gateway

Every AI feature goes through `server/services/aiGateway.js`. It supports text generation, JSON generation, mentor chat and agent tool calling across five providers:

| Provider | Default model | Required variables |
| --- | --- | --- |
| **TokenRouter** (default) | `deepseek/deepseek-v4.1-flash-1017-free` | `TOKEN_ROUTER_API_KEY` |
| Gemini | `gemini-2.5-flash` | `GEMINI_API_KEY` |
| Grok | `grok-4.7` | `GROK_API_KEY` or `XAI_API_KEY` |
| LinkAI | Set explicitly | `LINK_AI_API_KEY`, `LINK_AI_MODEL` (or `AI_MODEL` when LinkAI is the default) |
| DeepSeek | `deepseek-chat` | `DEEPSEEK_API_KEY` |

How routing works:

- Providers are tried in order: `AI_PROVIDER` first, then `AI_FALLBACKS`.
- `AI_PROVIDER=tokenrouter` is the default. Set it to `gemini`, `grok`, `linkai` or `deepseek` to use another provider first.
- `AI_FALLBACKS` defaults to `gemini,grok,linkai,deepseek`. Only providers with a key (and a model, for LinkAI) are used; missing keys are skipped safely. Set `AI_FALLBACKS=none` to disable fallbacks.
- If a provider rejects the key, hits a quota, cannot use its model or times out, the gateway tries the next configured provider. If every provider fails, the API returns a stable `AI_*` error code.
- `AI_MODEL` overrides only the default provider's model. `AI_TIMEOUT_MS` sets each provider request's timeout (default `300000` ms). The web client waits a little longer so the server's provider-specific error reaches the page first.
- A full roadmap is the longest AI request. With the default free TokenRouter model it can take a few minutes; chat, debugging and project ideas normally finish much faster.
- OpenAI-compatible providers (TokenRouter, Grok, LinkAI, DeepSeek) share one request format. Gemini's native SDK is normalized to the same text/JSON/tool-call interface.
- `/api/health` reports the active provider and model name. API keys never leave the server.

### 4. Billing and payments (optional)

The app ships with a complete plan catalog, a per-action token ledger and both Razorpay and Stripe checkout. Plans are seeded into MongoDB the first time Billing is requested or the server starts; a superadmin can edit them later in **Admin → Billing**.

The default INR catalog is:

| Plan | Price | Tokens |
| --- | --- | --- |
| Starter (free) | ₹0 | 20 per month, refreshed monthly |
| Pro Learner | ₹499/month | 200 per month |
| Pro Learner Annual | ₹4,999/year | 2,400 granted upfront |
| 100 Token Booster | ₹199 one-time | 100, never expires |

AI actions use fixed server-side costs:

| Action | Tokens |
| --- | --- |
| Full roadmap generation | 5 |
| AI mentor message | 1 |
| Code debugging analysis | 2 |
| Project recommendations | 2 |
| Study agent run | 3 |

How billing behaves:

- **Prices never come from the browser.** Checkout sends only a plan id and gateway. The server loads the plan price from MongoDB, creates the gateway checkout and verifies the paid amount/signature before granting anything.
- **Paid subscriptions renew through the gateway.** The first successful invoice activates the plan. Every renewal grants that plan's token allowance again; annual plans grant the full year at activation. Cancelling stops future charges but keeps access until the current period ends.
- **Token packs are one-time purchases.** Verified payments credit tokens immediately and do not change the subscription.
- **Webhooks are idempotent.** Razorpay and Stripe signatures are checked against the raw request body, and each provider event plus each payment is recorded so a replay cannot credit twice.
- **Failed AI calls are refunded.** The fixed token cost is claimed before the provider call and returned automatically if the handler fails.
- **Demo and administrator accounts skip token charging.** Demo payments are blocked entirely.

To enable a gateway, add **one** of the following:

**Razorpay**
1. Create API keys at <https://dashboard.razorpay.com/app/keys> and set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
2. Add a webhook pointing to `https://your-api.example.com/api/billing/webhooks/razorpay` with a secret, then set `RAZORPAY_WEBHOOK_SECRET`.
3. Subscribe the webhook to at least `payment.captured`, `order.paid`, `subscription.charged`, `subscription.activated`, `subscription.cancelled`, `subscription.completed`, `subscription.paused`, `subscription.halted`, `subscription.expired` and `payment.failed`.

**Stripe**
1. Add your secret key from <https://dashboard.stripe.com/apikeys> as `STRIPE_SECRET_KEY`.
2. Add a webhook pointing to `https://your-api.example.com/api/billing/webhooks/stripe`, then set `STRIPE_WEBHOOK_SECRET`.
3. Subscribe it to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated` and `customer.subscription.deleted`.

If both gateways are configured, learners choose one at checkout. If neither is configured, the free plan and all non-payment features still work, and Billing explains that payments are unavailable. The admin overview shows gateway/webhook readiness. `server/.env.example` contains every variable; never commit real keys.

### 5. Start the app

Make sure MongoDB is running, then from the project root:

```bash
npm run dev
```

- Frontend: <http://localhost:5173>
- API: <http://localhost:5000>
- Health check: <http://localhost:5000/api/health>

Register an account, complete onboarding and generate your first roadmap. In a hurry? Open <http://localhost:5173/login> and click **Explore the demo account**. It creates a shared demo user with sample content on first use and signs you straight into the dashboard. Click **Open the superadmin demo** to explore the administration workspace with full permissions.

The superadmin demo is a high-privilege shared account, so it is enabled outside production and disabled in production by default. Set `ENABLE_SUPERADMIN_DEMO=true` only on a private or throwaway demo deployment if you need it there; leave it unset or `false` on any public site.

### 6. Running without an AI key

Leave every provider key blank and restart the server. The gateway skips unconfigured providers, and authentication, onboarding, practice challenges and progress tracking still work. AI pages show a clear setup notice instead of failing silently or returning fake content.

The demo account does not depend on AI: its sample roadmap, completed topics and solved challenges are seeded into MongoDB the first time someone uses the demo login. Dashboard statistics are calculated from those saved records, not hard-coded. Because the demo account is shared, changes made during a demo are visible to the next visitor.

### 7. Seed dummy data for every model

With MongoDB running, add realistic sample data for users, roadmaps, progress, mentor chats, project recommendations, agent runs and audit logs:

```bash
npm run seed:dummy
```

The command is idempotent and only replaces the six seed accounts listed below. It does not touch your own account, the built-in demo accounts or any other data. Re-run it at any time to reset the seed workspace.

| Login | Role | State |
| --- | --- | --- |
| `seed.superadmin@lifepilot.local` | superadmin | Active |
| `seed.admin@lifepilot.local` | admin | Active |
| `seed.ava@lifepilot.local` | learner | Active, React roadmap in progress |
| `seed.noah@lifepilot.local` | learner | Active, Python automation roadmap |
| `seed.mia@lifepilot.local` | learner | Active, frontend roadmap with a draft |
| `seed.liam@lifepilot.local` | learner | Suspended account with existing data |

The default password is `Seed@12345`; set `SEED_PASSWORD` to override it. The seed includes published, archived and draft roadmaps, completed topics and challenges, project sets, an agent run awaiting confirmation, and administrator audit history.

---

## Available scripts

Run these from the project root unless noted otherwise.

| Command | Description |
| --- | --- |
| `npm run setup` | Install root, server and client dependencies |
| `npm run dev` | Run the API and Vite dev server together |
| `npm run dev:server` | Run only the Express API with nodemon |
| `npm run dev:client` | Run only the Vite frontend |
| `npm run build` | Create a production build in `client/dist` |
| `npm start` | Start the Express server |
| `npm run seed:dummy` | Reset and seed dummy data for every MongoDB model |
| `npm test` | Run the server test suite |

---

## Environment variables

All variables live in `server/.env` (server-side only).

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `PORT` | No | `5000` | Express server port |
| `NODE_ENV` | No | `development` | `development`, `test` or `production` |
| `MONGODB_URI` | Yes | `mongodb://127.0.0.1:27017/lifepilot` | MongoDB connection string |
| `JWT_SECRET` | Yes in production | Development fallback | Secret used to sign JWTs |
| `JWT_EXPIRES_IN` | No | `7d` | JWT lifetime |
| `AI_PROVIDER` | No | `tokenrouter` | Default AI provider: `tokenrouter`, `gemini`, `grok`, `linkai` or `deepseek` |
| `AI_FALLBACKS` | No | `gemini,grok,linkai,deepseek` | Comma-separated fallback providers, or `none` |
| `AI_MODEL` | No | empty | Overrides only the default provider's model |
| `AI_TIMEOUT_MS` | No | `300000` | Per-provider AI request timeout in milliseconds |
| `TOKEN_ROUTER_API_KEY` | For AI | empty | TokenRouter API key (default provider) |
| `TOKEN_ROUTER_MODEL` | No | `deepseek/deepseek-v4.1-flash-1017-free` | TokenRouter model |
| `GEMINI_API_KEY` | For AI | empty | Google Gemini API key |
| `GEMINI_MODEL` | No | `gemini-2.5-flash` | Gemini model name |
| `GROK_API_KEY` | For AI | empty | xAI Grok API key (`XAI_API_KEY` also accepted) |
| `GROK_MODEL` | No | `grok-4.7` | Grok model name |
| `LINK_AI_API_KEY` | For AI | empty | LinkAI API key |
| `LINK_AI_MODEL` | For AI | empty | LinkAI model name; required when LinkAI is enabled (or set `AI_MODEL` if LinkAI is the default) |
| `DEEPSEEK_API_KEY` | For AI | empty | DeepSeek official API key |
| `DEEPSEEK_MODEL` | No | `deepseek-chat` | DeepSeek model name |
| `CLIENT_URL` | No | `http://localhost:5173` | Allowed CORS origin (comma-separated values supported) |
| `AI_RATE_LIMIT` | No | `30` | AI requests per user per 15 minutes |
| `BILLING_CURRENCY` | No | `INR` | Catalog currency (`INR` or `USD`) |
| `TOKEN_COST_ROADMAP` | No | `5` | Tokens charged per roadmap generation |
| `TOKEN_COST_MENTOR` | No | `1` | Tokens charged per mentor message |
| `TOKEN_COST_DEBUGGER` | No | `2` | Tokens charged per debugging analysis |
| `TOKEN_COST_PROJECTS` | No | `2` | Tokens charged per project recommendation set |
| `TOKEN_COST_AGENT` | No | `3` | Tokens charged per study agent run |
| `RAZORPAY_KEY_ID` | For Razorpay | empty | Public Razorpay key id passed to Checkout |
| `RAZORPAY_KEY_SECRET` | For Razorpay | empty | Razorpay API secret (server only) |
| `RAZORPAY_WEBHOOK_SECRET` | For Razorpay | empty | Verifies `X-Razorpay-Signature` webhook headers |
| `STRIPE_SECRET_KEY` | For Stripe | empty | Stripe API secret (server only) |
| `STRIPE_WEBHOOK_SECRET` | For Stripe | empty | Verifies the `Stripe-Signature` header |
| `STRIPE_API_VERSION` | No | `2024-06-20` | Stripe API version header |
| `ENABLE_SUPERADMIN_DEMO` | No | `true` outside production, `false` in production | Enables the one-click superadmin demo login. Only use on a private demo deployment. |

Provider base URLs can be overridden with `TOKEN_ROUTER_BASE_URL`, `GROK_BASE_URL` (or `XAI_BASE_URL`), `LINK_AI_BASE_URL` and `DEEPSEEK_BASE_URL`. They are only needed for self-hosted gateways or region-specific endpoints.

The frontend uses `/api` by default through the Vite proxy. For a separately hosted frontend, set `VITE_API_URL` to the API base URL at build time.

---

## API overview

All routes are prefixed with `/api`. Protected routes require `Authorization: Bearer <token>`.

| Method | Route | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | API, database and AI configuration status |
| `POST` | `/auth/register` | Public | Create an account and receive a JWT |
| `POST` | `/auth/login` | Public | Log in and receive a JWT |
| `POST` | `/auth/demo` | Public | Create or reuse the learner demo account and receive a JWT |
| `POST` | `/auth/demo/superadmin` | Public + config | Create or reuse the superadmin demo account (disabled in production by default) |
| `GET` | `/auth/me` | Yes | Current user, role and effective permissions |
| `GET` | `/admin/overview` | `admin:access` | Platform metrics, role counts, content totals and access matrix |
| `GET` | `/admin/users` | `users:read` | Search/filter/paginate users with learning stats |
| `PATCH` | `/admin/users/:userId/role` | `users:role` | Change a user's role (superadmin only) |
| `PATCH` | `/admin/users/:userId/status` | `users:status` | Suspend or reactivate an account (superadmin only) |
| `DELETE` | `/admin/users/:userId` | `users:delete` | Delete an account and its learning data (superadmin only) |
| `GET` | `/admin/data/:model` | `data:read` | Paginated data directory; model is `roadmaps`, `progress`, `chats`, `projects` or `agent-runs` |
| `GET` | `/admin/data/:model/:id` | `data:read` | Full record, owner and related context |
| `POST` | `/admin/data/roadmaps` | `data:manage` | Create a draft or published roadmap for one learner, selected learners or all active learners via `audience` |
| `PATCH` | `/admin/data/roadmaps/:id` | `data:manage` | Edit roadmap details, phases, topics and exercises |
| `PATCH` | `/admin/data/roadmaps/:id/status` | `data:manage` | Publish a draft or move a roadmap back to draft |
| `PATCH` | `/admin/data/roadmaps/:id/active` | `data:manage` | Archive or activate a published roadmap; activation archives the learner's other active roadmap |
| `DELETE` | `/admin/data/roadmaps/:id` | `data:manage` | Delete a roadmap and its completed-topic entries |
| `DELETE` | `/admin/data/progress/:id` | `data:manage` | Reset progress and clear every roadmap topic checkmark for that learner |
| `DELETE` | `/admin/data/chats/:id` | `data:manage` | Delete a mentor conversation |
| `DELETE` | `/admin/data/projects/:id` | `data:manage` | Delete a saved project recommendation set |
| `DELETE` | `/admin/data/agent-runs/:id` | `data:manage` | Delete an agent run and its planning history |
| `GET` | `/admin/audit-logs` | `audit:read` | Paginated administrator audit history |
| `GET` | `/admin/billing/stats` | `billing:read` | Subscription, plan, revenue and gateway readiness stats |
| `GET` | `/admin/billing/plans` | `billing:read` | Full plan catalog with provider readiness and subscriber counts |
| `POST` | `/admin/billing/plans` | `billing:manage` | Create a plan (superadmin only) |
| `PATCH` | `/admin/billing/plans/:planId` | `billing:manage` | Edit a plan; price/interval changes require no live subscribers |
| `DELETE` | `/admin/billing/plans/:planId` | `billing:manage` | Archive a plan without changing existing subscribers |
| `GET` | `/admin/billing/subscriptions` | `billing:read` | Search/paginate learner subscriptions and balances |
| `POST` | `/admin/billing/subscriptions/:userId/plan` | `billing:manage` | Assign a plan and credit its allowance |
| `POST` | `/admin/billing/subscriptions/:userId/tokens` | `billing:manage` | Credit or deduct tokens with an audit reason |
| `POST` | `/admin/billing/subscriptions/:userId/cancel` | `billing:manage` | Cancel a gateway or manual subscription |
| `GET` | `/admin/billing/payments` | `billing:read` | Paginated payment reconciliation records |
| `GET` | `/billing/plans` | Public | Sanitized active catalog, token costs and gateway availability |
| `GET` | `/billing/me` | Yes | Current plan, token balance, ledger and payment history |
| `POST` | `/billing/checkout` | Yes | Create a Razorpay/Stripe checkout for a plan id |
| `POST` | `/billing/confirm` | Yes | Verify and apply a returned Razorpay/Stripe checkout |
| `POST` | `/billing/cancel` | Yes | Cancel a gateway subscription at period end |
| `POST` | `/billing/free-plan` | Yes | Move an eligible learner back to the free plan |
| `POST` | `/billing/webhooks/razorpay` | Signature | Razorpay webhook receiver (raw body verified) |
| `POST` | `/billing/webhooks/stripe` | Signature | Stripe webhook receiver (raw body verified) |
| `GET` | `/users/me` | Yes | Profile |
| `PATCH` | `/users/me` | Yes | Update profile and onboarding preferences |
| `PATCH` | `/users/me/password` | Yes | Change password with current-password check |
| `GET` | `/roadmap` | Yes | Active roadmap with computed statistics |
| `POST` | `/roadmap/generate` | Yes + AI | Generate and save a new roadmap |
| `PATCH` | `/roadmap/topics/:topicId` | Yes | Mark a topic complete or reopen it |
| `GET` | `/mentor/chats` | Yes | Chat history list |
| `GET` | `/mentor/chats/:chatId` | Yes | One conversation |
| `POST` | `/mentor/chat` | Yes + AI | Send a message and get a reply |
| `DELETE` | `/mentor/chats/:chatId` | Yes | Delete a conversation |
| `POST` | `/debugger/analyze` | Yes + AI | Analyse code and an error message |
| `GET` | `/practice` | Yes | List challenges with filters and user meta |
| `GET` | `/practice/:challengeId` | Yes | Challenge detail; solutions hidden until solved |
| `POST` | `/practice/:challengeId/complete` | Yes | Mark solved and award points once |
| `GET` | `/progress/summary` | Yes | Dashboard statistics |
| `GET` | `/projects/latest` | Yes | Latest saved project recommendations |
| `POST` | `/projects/recommend` | Yes + AI | Generate new project ideas |
| `POST` | `/agent/run` | Yes + AI | Run the planning agent with tool calling |
| `GET` | `/agent/runs/:runId` | Yes | Load an agent run |
| `POST` | `/agent/runs/:runId/confirm` | Yes | Approve a pending agent action |
| `POST` | `/agent/runs/:runId/dismiss` | Yes | Reject a pending agent action |

AI endpoints are rate-limited per authenticated user. Errors use stable codes such as `AI_NOT_CONFIGURED`, `AI_AUTH_FAILED`, `AI_BUSY`, `AI_MODEL_ERROR`, `AI_TIMEOUT`, `AI_EMPTY_RESPONSE`, `AI_INVALID_RESPONSE` and `AI_RATE_LIMITED`, which the frontend turns into helpful messages.

---

## Roles and permissions

The server is the source of truth. Every protected route reloads the user document, checks that the account is active and verifies the required permission. The client receives an effective permission list only to hide controls it should not show.

| Permission | Learner | Administrator | Superadmin |
| --- | :---: | :---: | :---: |
| Own learning workspace | Yes | Yes | Yes |
| `admin:access` — open the administration workspace | — | Yes | Yes |
| `users:read` — view users and learning summaries | — | Yes | Yes |
| `data:read` — inspect roadmaps, progress, chats, projects and agent runs | — | Yes | Yes |
| `audit:read` — read the administrator audit log | — | Yes | Yes |
| `users:role` — promote or demote roles | — | — | Yes |
| `users:status` — suspend or reactivate accounts | — | — | Yes |
| `users:delete` — delete accounts and their data | — | — | Yes |
| `data:manage` — create/edit/publish/draft roadmaps, reset progress and delete records | — | — | Yes |

Enforced guardrails:

- A suspended account cannot log in, and its existing JWTs stop working on the next request.
- Nobody can change their own role, suspend their own account or delete their own account through the admin API.
- Built-in learner and superadmin demo accounts are protected from role, status and deletion changes.
- At least one active superadmin must remain; demoting or suspending the last one is rejected.
- Role and status changes take effect immediately because permissions are read from the current user document, not from the JWT payload.
- Every role change, suspension, reactivation and deletion is written to an append-only audit log with the actor, target, timestamp, IP and user agent.
- Deleting a user also removes their roadmaps, progress, chats, project recommendations and agent runs.
- Every content read and mutation is permission-checked; the data service re-checks `data:manage` before any create, edit, publish/draft, archive, reset or delete.
- Draft roadmaps are hidden from the learner and cannot be activated. Publishing makes the roadmap visible and active, and archives the learner's other active roadmaps.
- Roadmap creation supports three audiences: `single` (one `ownerId`), `selected` (an `ownerIds` array, deduplicated) and `all` (every active learner account).
- The `all` audience excludes demo accounts, administrators, superadmins and suspended learners. Explicit single/selected targets must be learner accounts; suspended learners can be chosen deliberately so content is ready when they return.
- Every targeted learner receives an independent roadmap copy with fresh phase and topic IDs, keeping progress isolated per learner. Publishing a batch activates each copy and archives that learner's previously active roadmap.
- Each copy gets its own `roadmap.created` audit entry. The entries share a `batchId` and record the audience, batch size and how many other roadmaps were archived.
- Moving a published roadmap back to draft deactivates and hides it without deleting its phases, topics or saved completion history.
- Editing roadmap content preserves completion for retained topic IDs, removes progress entries for deleted topics and updates stored titles/time estimates.
- Activating a published roadmap archives the learner's other active roadmaps so each learner has one active path.
- Deleting a roadmap also removes its completed-topic entries from the learner's progress record.
- Resetting progress deletes the progress document and clears all roadmap topic checkmarks, challenges, points and streaks.
- Content owned by built-in learner or superadmin demo accounts can be inspected but not changed or deleted.
- Every privileged content action is appended to the audit log with the owning learner, record title and relevant counts.

---

## AI agent safety

LifePilot's agent uses controlled AI function calling through the provider gateway with five tools:

- `getUserProgress`
- `getNextLearningTask`
- `recommendProjects`
- `updateTopicStatus`
- `saveRoadmap`

Read tools run immediately. Write tools (`updateTopicStatus` and `saveRoadmap`) only create a **pending action**; nothing changes until the user presses **Approve** in the dashboard. Tool arguments are validated with Zod, roadmap topics are scoped to the signed-in user, and the agent is limited to four tool rounds and six tool calls per run.

The debugger treats submitted code as **text only**. LifePilot never executes user-submitted code on the server.

---

## Testing

Run the backend suite:

```bash
npm test
```

The tests use `mongodb-memory-server`, so they do not touch your development database. They cover:

- Registration, login, duplicate emails, validation, profile isolation and password changes.
- Demo login creation, seeded roadmap/progress data and reuse of the same demo account.
- Superadmin demo login, role/permission matrix, read-only administrator access and configuration kill switch.
- Admin guardrails: self-management blocks, demo-account protection, last-superadmin protection and suspended-session invalidation.
- User directory search/filter/pagination (including demo-account filtering), cascade deletion of learning data and audit-log entries.
- Full model data management: list/detail reads for roadmaps, progress, chats, projects and agent runs; archive/activate, progress reset, record deletion, owner search, status filters, pagination and validation.
- Roadmap authoring: superadmin create/edit, single/selected/all audience targeting, independent copies and topic IDs, draft/published filters, publish/draft transitions, draft visibility, activation rules, deduplication, suspended/demo/staff exclusion and audit batches.
- Content guardrails: demo-owned content protection, roadmap/progress consistency after edits, deletion or reset, and content audit entries.
- Roadmap statistics and topic completion, including reopening topics and cross-user access checks.
- Practice solution hiding, one-time scoring and progress integration.
- Agent confirmation, dismissal, ownership checks and roadmap replacement.
- AI gateway routing: TokenRouter as the default OpenAI-compatible provider, provider fallback after rate limits, clear auth/model errors, Gemini native content/tool-schema conversion, and tool-call replay for the agent.
- Missing AI key handling and AI validation-before-provider behavior.
- Billing catalog sanitization, free-plan bootstrap, token charging/refunds, admin-only plan changes, server-side checkout pricing, Razorpay/Stripe signature checks and one-time rolling renewal grants.
- JSON parsing, date helpers, roadmap calculations and Zod schemas.

Verify the production frontend build:

```bash
npm run build
```

> The first `npm test` run downloads a temporary MongoDB binary. On Windows, `mongodb-memory-server` may also require the [Microsoft Visual C++ Redistributable](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist). Tests require internet access for that first download.

---

## Production build

```bash
npm run build
npm start
```

When `client/dist` exists, Express serves the built React app and its client-side routes. Set `NODE_ENV=production`, a strong `JWT_SECRET`, a production MongoDB URI and at least one AI provider key in the server environment before starting.

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `Cannot reach the server` | Confirm the API is running on port 5000 and MongoDB is reachable. |
| API exits with a MongoDB error | Start MongoDB locally or use an Atlas connection string. |
| AI pages show a setup notice | Add `TOKEN_ROUTER_API_KEY` or another provider key to `server/.env`, then restart the server. |
| `AI_AUTH_FAILED` | The named provider rejected its key. Check the environment variable in the error message (`TOKEN_ROUTER_API_KEY`, `GEMINI_API_KEY`, etc.). |
| `AI_MODEL_ERROR` | Check the named provider's model variable, such as `TOKEN_ROUTER_MODEL`, `GEMINI_MODEL` or `LINK_AI_MODEL`. |
| `AI_TIMEOUT` | A full roadmap can take several minutes on slower free models. Raise `AI_TIMEOUT_MS`, check the provider/network connection, or configure a faster model or fallback provider. |
| Rate-limit errors | Wait for the 15-minute window to reset or raise `AI_RATE_LIMIT`. The gateway automatically tries configured fallbacks first. |
| Tests cannot start MongoDB on Windows | Install the Microsoft Visual C++ Redistributable, then rerun `npm test`. |

---

## Notes

- Practice challenges are curated static learning content. Scores and completions are stored in MongoDB, while solutions are revealed only after a user marks a challenge as solved.
- Old roadmaps are archived with `isActive: false` instead of being deleted. Superadmins can create new roadmaps, edit existing ones, save drafts, publish and activate them from the data manager.
- Draft roadmaps are excluded from learner roadmap, dashboard, mentor and project context queries. Publishing a draft activates it and archives the learner's other active roadmap.
- One user can never read or modify another user's roadmap, chats, progress or agent runs. Administrators get read-only access to platform data; only superadmins can mutate it.
- The data manager is an administrative view over the same MongoDB models used by the learner app. There is no separate copy of the data.
- Administration permissions are checked on the server for every request; hiding a button in the UI is never treated as security.
- All AI features share one gateway, so changing `AI_PROVIDER` switches roadmap generation, mentor chat, debugging, project ideas and the agent without code changes.
- API keys stay on the server. Nothing sensitive is exposed through Vite environment variables, and the health endpoint only reports provider/model names.
- The superadmin demo is a shared, full-permission account. It is intended for private demos only and is disabled in production by default.
