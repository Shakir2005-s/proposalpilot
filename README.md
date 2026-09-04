# ProposalPilot

## Project Overview

ProposalPilot is an AI-powered freelance proposal assistant. It analyzes a job posting against a user's skills and portfolio, scores how well the job fits, and drafts a tailored proposal when the fit is strong.

This is a Phase 3 prototype. The repository implements a working end-to-end pipeline: job ingestion, a REST API, a PostgreSQL-backed persistence layer, a deterministic agent orchestrator, real Groq-backed LLM calls, and a Next.js frontend that lists jobs, triggers analysis, and renders results.

The repository is developer-focused. It runs locally against a PostgreSQL instance and requires a valid Groq API key for real AI generation.

## Problem

Freelancers evaluate job postings against their portfolio and skills before deciding whether to bid, then write a proposal from scratch for each posting. This is time-consuming and repetitive. ProposalPilot is intended to automate the evaluation and drafting so a freelancer can review an analysis and a draft rather than starting from zero.

## Solution

ProposalPilot runs a supervised agent pipeline for a job:

1. **Research Agent** runs a bounded, LLM-directed loop: it decides whether to search the web (DuckDuckGo) for context about the opportunity, forms each search query itself based on the job and prior results, and stops when it has enough information.
2. **Portfolio Agent** compares the job against the user's portfolio projects and skills.
3. The two first stages run **in parallel**; the pipeline joins on both.
4. **Fit Score Agent** produces a 0–100 score, a recommendation, and strengths/gaps.
5. **Writer Agent** drafts a proposal **only when the fit score meets a threshold (≥ 70)**.

Every agent output is validated against a strict Zod schema before it is persisted. Results are stored per analysis (Research, portfolio matches, FitAssessment, Proposal) and can be retrieved and rendered in the web UI.

Capabilities still to come (multi-provider routing, memory, authentication, deployment) are listed under [Project Roadmap](#project-roadmap). They are not implemented.

## Current Implementation Status

| Feature | Status | Notes |
|---|---|---|
| API / backend foundation | Implemented | Express + TypeScript, CORS, JSON parsing, centralized error handling, rate limiting |
| PostgreSQL / Prisma | Implemented | Full schema + migrations; see [known discrepancy](#known-discrepancies) on the `Job` unique index |
| Job ingestion | Implemented | CLI worker (`npm run ingest:jobs`), mock jobs source, Zod validation, duplicate handling |
| User / portfolio data model | Implemented | `User`, `Skill`, `PortfolioProject` with relations; data must be seeded manually in the DB |
| Analysis workflow | Implemented | Persisted lifecycle: `RUNNING` → `COMPLETED` / `FAILED` with `errorMessage` |
| Parallel Research + Portfolio execution | Implemented | `Promise.allSettled` over both agents; pipeline joins before fit score |
| Fit Score | Implemented | Real LLM call, strict Zod validation, persisted as `FitAssessment` |
| Proposal generation | Implemented | Writer runs when fit score ≥ 70; proposal persisted |
| LLMProvider abstraction | Implemented | Provider-neutral contract in `src/llm/types.ts` |
| Groq integration | Implemented | Real `groq-sdk` calls (`llama-3.3-70b-versatile` default); no stub |
| Second LLM provider | Planned | Only Groq is implemented today |
| Multi-model routing | Planned | Not implemented |
| Agent tools / skills | Implemented (Research) | Research agent runs an LLM-directed Observe → Decide → Act loop with real web search (DuckDuckGo) |
| Reusable user memory | Implemented | Persistent key/value preferences (`UserMemory`) retrieved before proposal generation; see [Memory](#memory) |
| Memory management API | Implemented | `GET/PUT/DELETE /users/:id/memory/:key?` to create/update/read stable preferences |
| Validation | Implemented | Zod schemas on every agent output; UUID validation on API routes; env validation |
| Failure handling | Implemented | `FAILED` status, sanitized `errorMessage`, 400/404/500 API mapping |
| Tests | Implemented | 270 Vitest tests across 19 backend test files (all passing); project-wide `src/**` coverage ≥ 70% enforced |
| Frontend UI | Implemented | Jobs list, job detail + Analyze button, results page |
| Authentication | Implemented | JWT auth with HTTP-only cookie, roles (USER/ADMIN), ownership checks. See [Authentication](#authentication) |
| Deployment | Planned | No Docker, CI, or hosting configuration |

## Architecture

The system has four main parts that are actually present in the repository:

- **Backend** — Node.js + TypeScript + Express + Prisma (PostgreSQL). Exposes the jobs and analysis API and runs the in-process agent orchestrator.
- **Frontend** — Next.js (App Router) + React + Tailwind. Lists jobs, triggers analysis, and renders persisted results.
- **Worker** — CLI job ingestion worker that reads a mock jobs source, validates it, and writes to the database.
- **Composition Root** — wires the concrete `GroqClient` into the `LLMProvider` dependency and the PostgreSQL `MemoryStore` into the Writer, both used by the supervisor and agents.

```mermaid
flowchart TB
    subgraph PP["PROPOSALPILOT"]
        Frontend["Web Application<br/>Next.js / React"]
        API["API Server<br/>Node.js + TypeScript / Express"]
        Worker["Job Ingestion Worker<br/>CLI, no reasoning"]
        Supervisor["Supervisor<br/>(deterministic orchestrator)"]
        subgraph Agents["AI Agent Modules"]
            Research["Research Agent"]
            Portfolio["Portfolio Agent"]
            Fit["Fit Score Agent (Zod-validated)"]
            Writer["Writer Agent (Zod-validated)"]
        end
        subgraph Memory["Memory"]
            MemoryStore["MemoryStore interface"]
            PostgresMemory["PostgresMemoryStore"]
        end
        Database[("PostgreSQL via Prisma")]
    end
    MockJobs["Mock Jobs API"]
    Search["DuckDuckGo Instant Answer API"]
    Groq["Groq (groq-sdk)"]
    User["Freelancer"]
    User -->|"HTTPS"| Frontend
    Frontend -->|"REST API"| API
    API --> Database
    API --> Supervisor
    Worker --> MockJobs
    Worker --> Database
    Supervisor --> Research
    Supervisor --> Portfolio
    Research --> Fit
    Portfolio --> Fit
    Fit --> Writer
    Writer --> MemoryStore
    MemoryStore --> PostgresMemory
    PostgresMemory --> Database
    Research --> Search
    Agents -->|"LLMProvider"| Groq
```

Note: the diagram above only shows connections that exist in code. Groq is the single LLM provider; OpenRouter (shown in earlier documentation) is not implemented.

## Agent Workflow / Analysis Lifecycle

### Implemented workflow

`POST /jobs/:id/analyze` currently executes the full pipeline **synchronously within the HTTP request**. The persisted workflow is:

```mermaid
flowchart TB
    Start["POST /jobs/:id/analyze  { userId }"] --> Val["validate UUIDs (job + userId)"]
    Val --> Load["load User + Job (404 if missing)"]
    Load --> Create["create Analysis (status = RUNNING)"]
    Create --> S1["Stage 1<br/>Research and Portfolio in parallel (Promise.allSettled)"]
    S1 --> R["Research Agent<br/>(web search + LLM)"]
    S1 --> P["Portfolio Agent<br/>(portfolio + skills + LLM)"]
    R --> Join{"wait for BOTH"}
    P --> Join
    Join -->|"either fails"| Fail["Analysis = FAILED"]
    Join --> Persist1["persist Research + validated Portfolio Matches"]
    Persist1 --> S2["Stage 2<br/>Fit Score Agent"]
    S2 --> Persist2["persist FitAssessment"]
    Persist2 --> Check{"score >= 70?"}
    Check -->|"yes"| S3["Stage 3<br/>Writer Agent"]
    S3 --> Persist3["persist Proposal"]
    Check -->|"no"| Skip["skip Writer (logged)"]
    Persist3 --> Complete["Analysis = COMPLETED"]
    Skip --> Complete
    Fail --> Done["return summary to client"]
    Complete --> Done
```

Key rules, all implemented in `backend/src/agents/supervisor.ts`:

- Research and Portfolio are independent and run **in parallel**.
- Fit Score waits for **both** Research and Portfolio.
- Writer waits for Fit Score and runs only when `score >= 70`.
- The supervisor is a deterministic orchestrator; all domain reasoning happens inside the agents' LLM calls.
- Any stage failure marks the `Analysis` as `FAILED` with a sanitized `errorMessage` (no stack traces, secrets, or provider connection details).

### Genuinely agentic Research Agent

Within stage 1, the Research Agent (`backend/src/agents/researchAgent.ts`) is a bounded LLM-directed tool loop rather than a fixed query sequence:

```mermaid
flowchart TD
    Start["Initial observation: Job (title, description, clientName)"] --> Decide{"LLM decides next action<br/>(Zod-validated discriminated union)"}
    Decide -->|"SEARCH_WEB { query, reason }"| Act["Act: call webSearch tool"]
    Act --> Observe["Observe: append results / failure to working context"]
    Observe --> Decide
    Decide -->|"FINISH { reason }"| Synth["Synthesize final { summary, sources[] } from observations"]
    Synth --> Validate["Validate via ResearchOutputSchema (strict)"]
    Validate --> Out["Return ResearchOutput (unchanged contract)"]
    Limit{"iteration >= maxIterations (default 5)?"}
    Act -.-> Limit
    Limit -->|"yes, has observations"| Synth
    Limit -->|"yes, no observations"| Err["throw clear error"]
```

1. The agent **observes** the Job plus any accumulated web-search results.
2. It **reasons**: each turn it asks the LLM what to do next and validates the structured decision.
3. On `SEARCH_WEB` it **acts** by calling the (injectable) `webSearch` tool with an LLM-generated query, then **observes** the result and loops.
4. On `FINISH` it stops and the LLM synthesizes the final research output.
5. The loop is **bounded** by `maxIterations` (default 5), a max query length (300 chars), empty-query rejection, invalid-decision rejection, and web-search-failure handling — preventing infinite SEARCH_WEB loops.

This makes the Research agent's internal search planning genuinely agentic (LLM-directed decisions, tool invocation, iteration, and stopping). It does **not** make the whole ProposalPilot workflow an autonomous multi-agent system: the supervisor remains a deterministic orchestrator, and the portfolio/fit-score/writer stages are unchanged single-shot LLM calls.

### Memory

ProposalPilot includes a **reusable persistent memory layer** for stable user preferences and proposal-writing context. This is distinct from the per-analysis workflow rows (`Research`, `FitAssessment`, `Proposal`, matches) that are persisted for history but never re-read as agent input.

**What is stored.** A `UserMemory` row is a key/value preference owned by a user, with `createdAt`/`updatedAt`. A `@@unique([userId, key])` constraint keeps one value per key per user, so preferences are updated in place rather than accumulated. Example:

```text
User A:
  tone    = "professional but friendly"
  length  = "concise"
  honesty = "do not exaggerate my experience"
```

Arbitrary previous proposals are **not** auto-stored as memory — only explicitly set stable preferences are retained.

**Dependency direction** (constructor injection from the composition root):

```text
Writer Agent
  ├── LLMProvider        (generate proposals)
  └── MemoryStore        (retrieve user preferences)
             ↑
MemoryStore interface (src/memory/types.ts)
             ↑
PostgresMemoryStore (src/memory/PostgresMemoryStore.ts)
             ↑
PostgreSQL via Prisma (UserMemory table)
```

The Writer depends only on the `MemoryStore` interface — it contains no Prisma-specific memory logic. The composition root builds `createPostgresMemoryStore()` and injects it into `createProposalPilot({ llm, memory })`, which passes it to `createWriterAgent({ llm, memory })`.

**When memory is retrieved.** Immediately before proposal generation: after Fit Score completes and fit score ≥ 70, the Writer reads `getAllForUser(userId)` and formats the items into the prompt as a `USER PROPOSAL PREFERENCES` block. The prompt instructs the LLM to honor the preferences **unless they conflict with the job requirements or verified portfolio information** — memory never overrides factual evidence.

```mermaid
flowchart LR
    Analysis["Analysis(userId)"] --> Retrieve["Retrieve User Memory<br/>(getAllForUser)"]
    Retrieve --> Format["Format as USER PROPOSAL PREFERENCES"]
    Format --> Writer["Writer Prompt"]
    Writer --> LLM["LLM"]
    LLM --> Proposal["Proposal"]
```

**Where memory enters the workflow** (deterministic supervisor orchestrates; memory is scoped to the current user):

```text
Research (parallel) ──┐
                      ├── Fit Score ── retrieve memory ── Writer ── persist Proposal
Portfolio (parallel) ─┘
```

**How memory is managed.** User-facing preference endpoints are exposed:

| Method | Path | Description |
|---|---|---|
| `GET` | `/users/:id/memory` | List all memory for a user |
| `PUT` | `/users/:id/memory/:key` | Create or update a preference `{ "value": "..." }` |
| `DELETE` | `/users/:id/memory/:key` | Delete a preference |

All endpoints validate the `userId` as a UUID and 404 if the user does not exist. No frontend UI was added; the API is the management surface.

### Target Workflow / Work in Progress

The current pipeline runs synchronously inside the request, so `RUNNING` is a transient database state that clients normally never observe in the response. A natural follow-up is to make analysis asynchronous (queue + polling), which the UI already partially anticipates (`ResultsContent` renders a `RUNNING` state). This is future work, not yet implemented.

## LLM Architecture

The provider layer follows a composition-root pattern. Agents depend only on the provider-neutral interface; the concrete provider is created and injected by the composition root.

```text
Agents → LLMProvider ← GroqClient
                     ↑
              Composition Root
```

- `LLMProvider` (`backend/src/llm/types.ts`) is the provider-neutral contract (`generate<T>(prompt)`).
- `GroqClient` (`backend/src/llm/GroqClient.ts`) implements `LLMProvider` using the official `groq-sdk`. It makes real API calls (`chat.completions.create`), defaults to `llama-3.3-70b-versatile`, uses a 30s timeout and `maxRetries: 0`, and wraps provider errors without leaking the response.
- The composition root (`backend/src/composition/proposalPilot.ts`) builds `createGroqClientFromEnv()` and `createPostgresMemoryStore()`, passes both into `createProposalPilot({ llm, memory })`.
- Agents receive the provider via constructor (`createResearchAgent({ llm })`, etc.) and never import `GroqClient` directly. Tests assert this (see `writerAgent.test.ts`).

Groq is the only provider implementation. There is no second LLM provider and no routing logic.

## Database Architecture

All entities are defined in `backend/prisma/schema.prisma` (PostgreSQL):

- **User** — a freelancer. Has skills and portfolio projects. The pipeline validates the user is real before creating an analysis.
- **Skill** — a named skill owned by a user (`userId` FK).
- **PortfolioProject** — a project owned by a user (`userId` FK), with title, description, and URL. Used by the Portfolio Agent and referenced by matches.
- **Job** — an ingested job posting (title, description, clientName, source). Declares `@@unique([title, clientName])` in the schema.
- **Analysis** — one pipeline run for a `(user, job)` pair. Holds `status` (`RUNNING` / `COMPLETED` / `FAILED`) and an optional `errorMessage`.
- **Research** — one-to-one with `Analysis`; holds a summary and a JSON list of sources.
- **AnalysisPortfolioMatch** — join table from `Analysis` to `PortfolioProject`, with a `relevanceReason`.
- **FitAssessment** — one-to-one with `Analysis`; numeric score, recommendation, and JSON lists of strengths and gaps.
- **Proposal** — one-to-one with `Analysis`; the generated proposal text.
- **UserMemory** — reusable key/value preferences owned by a user (`userId` FK), with a `@@unique([userId, key])` constraint so each preference updates in place. This is the AI memory store (distinct from per-analysis persistence).

Three migrations exist: the initial schema, `add_analysis_error_message` (adds `Analysis.errorMessage`), and `add_user_memory` (adds the `UserMemory` table).

**Persistence vs. AI memory.** The `Analysis`/`Research`/`FitAssessment`/`Proposal`/`AnalysisPortfolioMatch` rows are workflow persistence: they record the outcome of a single run and are never re-read as agent context. `UserMemory` is the only store that is intentionally **retrieved and injected** into an LLM stage (the Writer) on later runs — that is what makes it reusable agent memory rather than history.

### Known discrepancies

- The `Job` model in `schema.prisma` declares `@@unique([title, clientName])`, but the initial migration SQL (`20260825075751_init`) does not create that unique index. The ingestion worker treats Prisma error `P2002` as a duplicate and relies on this constraint; the constraint must be applied to the live database (e.g. a Prisma drift-correcting migration) for that dedupe behavior to hold.

## Technology Stack

Dependencies verified in the repository:

- **Backend** — Node.js, TypeScript, Express 4, Prisma Client 5 / PostgreSQL, Zod 3, `groq-sdk`, `express-rate-limit`, `cors`, `dotenv`, `uuid`. Tooling: `tsx`, Vitest.
- **Frontend** — Next.js 16 (App Router), React 19, TypeScript 5, Tailwind CSS 4. No `next.config` file (stock configuration).

## Project Structure

```
backend/
  src/
    app.ts                Express app (no listen)
    index.ts              server bootstrap (loads dotenv)
    config/env.ts         env validation (JWT_SECRET required)
    auth/                 auth module (controller, middleware, schema, token service, routes)
    routes/               jobs, admin, profile routers
    controllers/          jobs, profile, admin controllers
    services/             jobs service (Prisma)
    agents/               supervisor + research/portfolio/fit-score/writer agents
    llm/                  LLMProvider types, GroqClient, logger, retry helper (used by GroqClient)
    composition/          proposalPilot (composition root)
    tools/webSearch.ts    DuckDuckGo Instant Answer wrapper
    workers/              job ingestion worker + mock jobs API
    lib/prisma.ts         Prisma singleton
    middleware/           errorHandler, notFound, rateLimiter
  prisma/schema.prisma    data model + migrations (User role/passwordHash)
  tests/                  23 Vitest test files

frontend/
  src/
    app/                  login, register, admin, jobs, profile pages
    components/           Navbar, Protected, AnalyzeButton, ResultsContent, FitScoreCard,
                          ResearchSection, PortfolioMatchesSection, ProposalSection, SkillsSection, PortfolioSection
    lib/api.ts            backend API client (credentials: include)
    lib/auth-context.tsx  AuthProvider + useAuth
    lib/types.ts          response types
```

## Setup

Prerequisites: Node.js (compatible with the `package.json` engines), a running PostgreSQL instance with a `DATABASE_URL`.

### Backend environment variables

Verified from `backend/src/config/env.ts`, `backend/src/llm/GroqClient.ts`, and `backend/.env.example`:

- `DATABASE_URL` — **required**; Postgres connection string used by Prisma and the backend.
- `GROQ_API_KEY` — **required** to construct the `GroqClient`. This is a real key for actual LLM calls; there is no stub fallback.
- `JWT_SECRET` — **required**; secret used to sign authentication JWTs. `env.ts` throws at startup if it is missing.
- `JWT_EXPIRES_IN` — optional; token lifetime, default `7d`.
- `FRONTEND_URL` — optional; allowed CORS origin. Defaults to `http://localhost:3001`. Must allow `credentials: true`.
- `NODE_ENV` — optional; `production` switches the auth cookie to `secure` + `sameSite: none`. Defaults to `development` (`sameSite: lax`).
- `GROQ_MODEL` — optional; default `llama-3.3-70b-versatile`.
- `PORT` — optional; default `3000`.
- `RATE_LIMIT_WINDOW_MS` — optional; default `60000`.
- `RATE_LIMIT_MAX` — optional; default `10`.

### Frontend environment variables

Verified from `frontend/src/lib/api.ts` and `frontend/.env.example`:

- `NEXT_PUBLIC_API_URL` — base URL of the backend; the code defaults to `http://localhost:3000`.

### Run backend (development)

```bash
cd backend
export DATABASE_URL='postgresql://postgres:postgres@localhost:5432/proposalpilot?schema=public'
export GROQ_API_KEY='<real groq key>'
npm install
npx prisma migrate dev    # apply migrations (see known discrepancy for Job unique index)
npm run dev
```

### Seed the database

Jobs are seeded by the ingestion worker:

```bash
cd backend
npm run ingest:jobs        # reads mock jobs, validates, inserts (dedupes on P2002)
npm run print:jobs         # prints persisted jobs
```

The system also needs at least one `User`, plus optional `Skill` and `PortfolioProject` rows, because analysis validates the user and portfolio matching draws on those tables. There is no seeding script for user/portfolio data yet; insert them manually (or via `prisma`/SQL) before running an analysis.

### Run the pipeline directly (CLI)

```bash
cd backend
npm run run:proposal -- <jobId> <userId>
```

This runs the supervisor outside HTTP with the given job/user IDs. It is not a UUID-validated API route; pass real IDs. The CLI defaults (`mock-job-1`, a zero UUID) resolve to no user and return `User not found` (the supervisor validates the user before the job).

### Run the frontend (development)

```bash
cd frontend
export NEXT_PUBLIC_API_URL='http://localhost:3000'
npm install
npm run dev
```

The frontend runs on port `3001` (see `next.config` / `frontend` `package.json` `dev` script), while the backend runs on port `3000` — hence the cross-origin setup with `FRONTEND_URL` and `credentials: true`.

## Authentication

ProposalPilot uses JWT-based authentication with an **HTTP-only cookie** (no `localStorage`). See [Security Model](#security-model) for details on cookies and CSRF.

### Backend auth module

- `POST /auth/register` — create an account. Accepts `{ name, email, password }`. `email` is normalized to lowercase and must be unique. `role` always defaults to `USER` server-side; it can never be set via public registration. Returns `409` on duplicate email.
- `POST /auth/login` — verify credentials (using `bcryptjs` password hashing), sign a JWT, and set the `auth_token` HTTP-only cookie. Returns `200` with the user, or `401` on invalid credentials.
- `POST /auth/logout` — clears the `auth_token` cookie.
- `GET /auth/me` — returns the currently authenticated user (`req.user` from the JWT) or `401` if there is no valid session.

### Roles and ownership

- `Role` enum: `USER` / `ADMIN`. `role` defaults to `USER` on registration.
- `authenticate` middleware reads the `auth_token` cookie, verifies the JWT, and populates `req.user` (`{ userId, role }`). 
- `authorizeRoles("ADMIN")` restricts a route to admins. Admin-only job CRUD lives under `/admin/jobs` (create/update/delete).
- The server derives identity **exclusively** from `req.user` (the verified JWT) — the client never supplies a `userId` for protected operations, and ownership checks return `403` when a user tries to read/write another user's skills, portfolio, memory, analyses, or proposals.
- Profile endpoints are available as `/profile/me/*` (authenticated) and legacy `/profile/:id/*` (ownership-checked). Owned-memory endpoints similarly support `/users/me/memory/*`.
- Analysis and results (`/jobs/:id/analyze`, `/jobs/:id/analysis`) require authentication and are scoped to the calling user.

### API

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | public | Basic health check |
| `POST` | `/auth/register` | public | Create account (always `USER`) |
| `POST` | `/auth/login` | public | Sign in, set cookie |
| `POST` | `/auth/logout` | public | Clear cookie |
| `GET` | `/auth/me` | **auth** | Current user |
| `GET` | `/jobs` | public | List all jobs |
| `GET` | `/jobs/:id` | public | Fetch a job by UUID |
| `GET` | `/jobs/:id/analysis` | **auth** | Latest analysis for the calling user |
| `POST` | `/jobs/:id/analyze` | **auth** | Run the pipeline for the calling user |
| `GET` | `/profile/me` | **auth** | Current user profile |
| `GET/PUT/DELETE` | `/profile/me/skills` | **auth** | Current user skills |
| `GET/PUT/DELETE` | `/profile/me/portfolio` | **auth** | Current user portfolio |
| `GET/PUT/DELETE` | `/users/me/memory/...` | **auth** | Current user preferences |
| `POST/PUT/DELETE` | `/admin/jobs[/:id]` | **admin** | Create/update/delete jobs |
| `GET` | `/profile/:id/*`, `/users/:id/memory/*` | **auth** | Legacy ownership-checked routes |

> The `/jobs/:id/analyze` request body no longer carries `userId`. Identity comes from the cookie.

### Security model

- **JWT in an HTTP-only cookie.** The backend signs the JWT and returns it via a `Set-Cookie: auth_token=...` that is `HttpOnly` (inaccessible to JS), scoped to the API origin. On the frontend, the API client always sends `credentials: 'include'` so the cookie is presented on every request. Nothing is stored in `localStorage`, reducing XSS-driven token exfiltration.
- **Password hashing.** Passwords are hashed with `bcryptjs` and stored as `User.passwordHash`; plaintext is never stored or logged, and the field is never leaked via `/auth/me` or other user responses.
- **No client-supplied identity.** Protected operations use `req.user.userId` from the verified JWT only. A `userId` in the request body/path is treated as a target for ownership checking, never as the acting identity.
- **Role enforcement.** Admin job CRUD is gated by `authorizeRoles("ADMIN")`; public registration can only ever create `USER` roles.
- **Error sanitization.** The error handler returns sanitized 400/404/500 responses and never exposes stack traces, JWT secrets, or provider details.
- **CSRF decision.** No dedicated CSRF token is implemented. The defense-in-depth posture is: (1) the auth cookie uses `SameSite=Lax` (dev) / `SameSite=None; Secure` (prod), which blocks most cross-site request forgery on state-changing routes, and (2) CORS is restricted to `FRONTEND_URL` with `credentials: true`, so cross-origin authenticated calls are rejected by the browser unless the origin is explicitly allowed. If the app later needs to support a broader set of sites or non-browser clients, an explicit CSRF token (e.g. double-submit cookie) should be added.

## Development and Testing

Backend scripts (from `backend/package.json`):

- `npm run dev` — `tsx watch src/index.ts`
- `npm run build` — `tsc -p .`
- `npm start` — `node dist/index.js`
- `npm test` — `vitest run`
- `npm run test:watch` — `vitest`
- `npm run ingest:jobs`, `npm run print:jobs`, `npm run run:proposal`

Frontend scripts (from `frontend/package.json`):

- `npm run dev`, `npm run build`, `npm start`, `npm run lint`

Test coverage (verified, `npm test`): **23 test files, 303 tests, all passing**. This includes `src/auth/**` and security/ownership coverage in `auth.controller.test.ts` (no plaintext password storage, no self-`ADMIN`, 401/403 enforcement, ownership isolation, cookie lifecycle). The memory module and Writer hit 100% statement/line/function coverage in `src/memory/**` and `src/agents/writerAgent.ts`.

The frontend has a lint pass but no automated tests yet.

## Project Roadmap

### Current — finishing the core feature (Week 6 branch)

- Resolve the `Job` unique-index drift between `schema.prisma` and the applied migration.
- Decide the synchronous analyze endpoint's fate: move to an async job with polling (the UI already renders a `RUNNING` state).
- Add a seeding script for a demo `User` + skills + portfolio projects so the flow runs out of the box.

### Week 7 planned work

- Second LLM provider (e.g. OpenRouter) behind `LLMProvider` and explicit provider selection/routing (multi-model routing).
- Agent tools/skills: add reusable tool abstractions (the unused generic `createAgent` runner was removed in the P0 hardening phase).
- Agent memory layer across analysis runs.

### Finalization

- Real-world job ingestion source and scheduled runs.
- Frontend tests and E2E coverage.
- Deployment: Docker, CI, and hosting configuration (none exist today).
- Consider an explicit CSRF token if a broader set of origins/clients becomes supported (see [Security model](#security-model)).

## Known Discrepancies

- `Job @@unique([title, clientName])` (schema) is missing from the initial migration; see [Database Architecture](#database-architecture).

## Contributing

Follow normal Git workflow against feature branches; include unit/integration tests where appropriate. Target code stays in `backend/` and `frontend/`; this README and `prompts.md` describe verified state only.

## Known limitation: no session/cross-analysis memory

The current pipeline (research, portfolio, fit-score, writer agents) is stateless per stage — each agent receives a single-shot prompt built from explicit function arguments, with no persisted conversation history the way the Phase 2 createAgent factory's closure-based messages array provided. Data does flow correctly between pipeline stages via arguments (research/portfolio results are passed into fitScoreAgent, fitScoreAgent's result into writerAgent), but there is no memory of past analyses across separate runs for the same user, and no in-agent multi-turn memory within a single stage.

This is a gap against the original proposal's stated "session memory keeps track of the current job and portfolio" and "past proposals and client research get stored... so matching gets better" claims. Deferring this to Week 7 as a secondary AI feature (using past Analysis/Research rows as retrieval context for new analyses), rather than retrofitting it now, since the current pipeline works end-to-end and the risk of destabilizing working code outweighs adding this mid-week.