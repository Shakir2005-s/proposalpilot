# ProposalPilot

ProposalPilot is an AI-powered freelance proposal assistant. It analyzes a job posting against a freelancer's skills and portfolio, scores how well the job fits, and drafts a tailored proposal when the fit is strong — optionally generating competing drafts from two different LLM providers.

This is a working, developer-focused prototype that runs locally against PostgreSQL. It uses real LLM calls (Groq by default, Google Gemini optionally) and persists the full analysis pipeline so every review can be re-visited in the web UI.

## Overview

The core workflow is a supervised agent pipeline triggered from the UI or the API:

```text
User → Job → Analysis → Research + Portfolio (parallel) → Fit Score → Proposal Generation → Persisted Results
```

1. A freelancer (or an admin) adds **skills** and **portfolio projects** that describe their background.
2. Jobs are seeded into the database by a CLI ingestion worker (mock source) or an admin.
3. The user picks a **job** and starts an **analysis**.
4. A deterministic **Supervisor** runs a **Research Agent** (an LLM-directed web-search loop) and a **Portfolio Agent** in parallel.
5. A **Fit Score Agent** scores the job 0–100 and lists strengths and gaps.
6. If the score is **≥ 70**, a **Writer Agent** drafts a proposal. When both LLM providers are configured, the Writer runs once per provider in parallel and each outcome is persisted independently as its own proposal.
7. All stages are persisted to PostgreSQL and rendered on the **results** page.

The pipeline runs **synchronously within the `POST /jobs/:id/analyze` request**; the `Analysis` row nevertheless tracks a `RUNNING → COMPLETED | FAILED` lifecycle.

## Features

Implemented today (verify against the repo before extending):

- **Authentication** — register/login/logout with JWT in an HTTP-only cookie; roles `USER` / `ADMIN`; ownership checks on all owned resources.
- **Job ingestion** — CLI worker (`npm run ingest:jobs`) that validates 11 mock postings with Zod, trims fields, and dedupes on the `Job(title, clientName)` unique index.
- **Job browsing** — public, paginated job list (`page`, `limit`, `total`, `totalPages`) and job detail.
- **Job analysis** — `POST /jobs/:id/analyze` (authenticated, rate-limited) runs the full pipeline and persists results.
- **AI research** — Research Agent runs a bounded, LLM-directed **Observe → Decide → Act** loop using a real DuckDuckGo web-search tool; it decides its own queries and when to stop.
- **Portfolio matching** — Portfolio Agent scores the job against the user's portfolio projects/skills; matches are re-validated against real project IDs before persisting.
- **Fit scoring** — LLM-generated 0–100 score, recommendation, strengths, and gaps, persisted as a `FitAssessment`.
- **Proposal generation** — Writer Agent drafts a proposal only when the fit score is ≥ 70.
- **Multiple LLM providers** — Groq is always wired (primary); Google Gemini runs a second, parallel writer pass when `GEMINI_API_KEY` is set. Same context, identical fit score, one proposal row per provider.
- **Provider-level failure handling** — each provider's outcome is persisted (`COMPLETED` / `FAILED`); one failing provider does not invalidate a successful one.
- **Persistent results** — research, fit assessment, portfolio matches, and per-provider proposals are stored per analysis and retrieved by the UI.
- **User memory/preferences** — PostgreSQL-backed key/value preferences (`UserMemory`) that are injected into the Writer's prompt on later runs.
- **Profile management UI/API** — manage skills and portfolio projects (`/profile` page and `/profile/me/*` API).
- **Admin job management** — admin-only UI and API to create/edit/delete job postings.
- **Frontend results UI** — results page renders fit score, strengths/gaps, portfolio matches, research (with sources), and a side-by-side proposal comparison with per-provider status badges and copy-to-clipboard.
- **Validation** — Zod schemas on every agent output, on auth input, on pagination, and UUID validation on route params.
- **Tests** — Vitest suite (23 files, 320 tests).

Not implemented (do not assume): asynchronous analysis queue/polling, scheduled or real-world job ingestion, vector/RAG memory, extra providers beyond Groq/Gemini (no OpenRouter), frontend automated tests, CSRF tokens, and any deployment configuration (no Docker, CI, or hosting files exist in the repo).

## Architecture

Four moving parts, all present in the repository:

- **Backend** — Node.js + TypeScript + Express + Prisma (PostgreSQL). Exposes the REST API, owns authentication, and runs the in-process agent orchestrator. The analysis pipeline executes inside the HTTP request.

- **Frontend** — Next.js (App Router) + React + Tailwind CSS v4. Authenticated pages for jobs, analysis results, profile, and admin; auth-aware sticky navigation.

- **Worker** — a CLI job-ingestion worker that reads the mock jobs source, validates records, and writes them to the database.

- **Composition root** — `backend/src/composition/proposalPilot.ts` creates the Groq client, optionally creates the Gemini client when configured, creates the PostgreSQL memory store, and injects these dependencies into the proposal pipeline.

```mermaid
flowchart TB
    User["Freelancer"]

    subgraph PP["PROPOSALPILOT"]
        Frontend["Web Application<br/>Next.js / React"]
        API["API Server<br/>Express / TypeScript"]

        subgraph Pipeline["Proposal Analysis Pipeline"]
            Supervisor["Supervisor<br/>(deterministic orchestrator)"]

            subgraph Stage1["Stage 1 — Parallel"]
                Research["Research Agent<br/>(LLM-directed web-search loop)"]
                Portfolio["Portfolio Agent"]
            end

            Fit["Fit Score Agent"]

            Memory["Load User Memory<br/>(PostgreSQL)"]

            subgraph Stage3["Stage 3 — Parallel Writer Calls"]
                GroqWriter["Writer Agent<br/>Groq"]
                GeminiWriter["Writer Agent<br/>Gemini"]
            end
        end

        subgraph MemoryLayer["Memory"]
            Store["MemoryStore interface"]
            PostgresMemory["PostgresMemoryStore"]
        end

        Database[("PostgreSQL via Prisma")]
    end

    Search["DuckDuckGo Instant Answer API"]
    Mock["Mock Jobs API<br/>(CLI worker)"]

    User -->|HTTPS| Frontend
    Frontend -->|REST API| API
    API --> Supervisor

    Supervisor --> Research
    Supervisor --> Portfolio

    Research -->|Web search| Search

    Research --> Fit
    Portfolio --> Fit

    Fit --> Memory

    Memory --> Store
    Store --> PostgresMemory
    PostgresMemory --> Database

    Memory -->|same writerContext| GroqWriter
    Memory -->|same writerContext| GeminiWriter

    GroqWriter -->|Proposal result| Database
    GeminiWriter -->|Proposal result| Database

    Supervisor -->|persist analysis| Database

    Mock -->|ingest jobs| Database
```

## Project Structure

```text
proposalpilot/
├── backend/
│   ├── src/
│   │   ├── agents/          supervisor + research/portfolio/fit-score/writer agents
│   │   ├── auth/            controller, middleware, schema, token service, routes
│   │   ├── composition/     proposalPilot.ts (composition root)
│   │   ├── config/env.ts    environment loading + required-var checks
│   │   ├── controllers/     analysis, jobs, admin, memory, profile
│   │   ├── llm/             LLMProvider types, GroqClient, GeminiClient, retry, logger
│   │   ├── memory/          MemoryStore interface, PostgresMemoryStore, prompt formatting
│   │   ├── middleware/      errorHandler, notFound, rateLimiter
│   │   ├── routes/          jobs, analysis, profile, users, admin
│   │   ├── services/        jobs.service, memory.service
│   │   ├── tools/           webSearch.ts (DuckDuckGo)
│   │   ├── workers/         jobInestionWorker + mockJobsApi
│   │   ├── index.ts         server bootstrap
│   │   └── app.ts           Express app (no listen)
│   ├── prisma/              schema.prisma + migrations
│   ├── tests/               23 Vitest test files
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── app/             /, /login, /register, /jobs, /jobs/[id], /jobs/[id]/results, /profile, /admin
│   │   ├── components/      Navbar, Protected, AnalyzeButton, ResultsContent, FitScoreCard,
│   │   │                     ResearchSection, PortfolioMatchesSection, ProposalCard, ProposalSection,
│   │   │                     SkillsSection, PortfolioSection
│   │   └── lib/             api.ts (API client), auth-context.tsx, types.ts, proposalErrors.ts
│   └── package.json
├── README.md
└── prompts.md
```

## Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript 5, Tailwind CSS 4, ESLint 9 |
| Backend | Node.js, TypeScript, Express 4, Prisma Client 5, Zod 3, `jsonwebtoken`, `bcryptjs`, `express-rate-limit`, `cors`, `cookie-parser`, `dotenv`, `uuid` |
| Database | PostgreSQL (Prisma ORM) |
| AI / LLM | `groq-sdk` (primary), `@google/genai` (optional secondary), Zod-validated structured outputs, DuckDuckGo Instant Answer (web search) |
| Testing | Vitest 4 + `@vitest/coverage-v8` |
| Tooling | `tsx` (backend dev runner), `npm` (both apps) |

There is no root-level `package.json`; the backend and frontend are independent npm projects.

## Prerequisites

- **Node.js 20 or newer** and `npm`.
- **PostgreSQL** running locally (the repo has no Docker configuration). Prisma uses `DATABASE_URL`.
- A **Groq API key** (https://console.groq.com) — the primary LLM provider. The backend throws at startup without it.
- Optional: a **Google Gemini API key** (https://aistudio.google.com) to enable the second writer provider.

## Environment Variables

### Backend (`backend/.env`, see `backend/.env.example`)

| Variable | Required | Description | Example |
|---|---|---|---|
| `DATABASE_URL` | **Yes** | PostgreSQL connection string (Prisma + app). Server throws if missing. | `postgresql://postgres:postgres@localhost:5432/proposalpilot?schema=public` |
| `GROQ_API_KEY` | **Yes** | Groq API key used by the primary LLM client. Backend throws without it. | `gsk_...` |
| `JWT_SECRET` | **Yes** | Secret used to sign authentication JWTs. Server throws if missing. | `a-long-random-string` |
| `JWT_EXPIRES_IN` | No | JWT lifetime (default `24h`). | `24h` |
| `PORT` | No | Backend HTTP port (default `3000`). | `3000` |
| `GROQ_MODEL` | No | Groq model (default `llama-3.3-70b-versatile`). | `llama-3.3-70b-versatile` |
| `GEMINI_API_KEY` | No | Enables the optional second Writer pass via Gemini. | `AIza...` |
| `GEMINI_MODEL` | No | Gemini model (default `gemini-3.6-flash`). A deprecated `gemini-2.5-flash` value is auto-mapped with a warning. | `gemini-3.6-flash` |
| `RATE_LIMIT_WINDOW_MS` | No | Rate-limit window for `POST /jobs/:id/analyze` (default `60000`). | `60000` |
| `RATE_LIMIT_MAX` | No | Max analyzed requests per window (default `10`). | `10` |
| `FRONTEND_URL` | No | Allowed CORS origin for the frontend (default `http://localhost:3001`). Must match where the Next.js dev server runs. | `http://localhost:3001` |
| `NODE_ENV` | No | `production` switches the auth cookie to `Secure` + `SameSite=None` (default `development`). | `development` |

### Frontend (`frontend/.env.local`, see `frontend/.env.example`)

| Variable | Required | Description | Example |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | No | Base URL of the backend API (default `http://localhost:3000`). | `http://localhost:3000` |

## Local Development Setup

A developer who has never run this project before can follow these steps end to end.

### Step 1 — Clone the repository

```bash
git clone <repository-url> proposalpilot
cd proposalpilot
```

### Step 2 — Install dependencies

```bash
cd backend
npm install

cd ../frontend
npm install
```

There is no root `package.json` — install inside each app separately.

### Step 3 — Configure environment variables

Create the backend config from the example:

```bash
cd backend
cp .env.example .env
```

Edit `backend/.env` and fill in at minimum:

- `DATABASE_URL` — your local PostgreSQL connection string.
- `GROQ_API_KEY` — a real key from https://console.groq.com.
- `JWT_SECRET` — any strong random string.

Leave the Gemini variables empty unless you want the second provider. Keep `FRONTEND_URL=http://localhost:3001` and `PORT=3000`.

Create the frontend config:

```bash
cd ../frontend
cp .env.example .env.local
```

`NEXT_PUBLIC_API_URL` defaults to `http://localhost:3000`, which matches the backend, so no edit is normally required.

> Never commit `.env` / `.env.local` files — the repo's `.gitignore` excludes them.

### Step 4 — Start PostgreSQL

There is no Docker configuration in the repo, so run PostgreSQL yourself. For example, with Docker:

```bash
docker run -d --name proposalpilot-postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=proposalpilot \
  -p 5432:5432 \
  postgres:16
```

Or use a locally installed PostgreSQL. Verify it is reachable:

```bash
pg_isready -h localhost -p 5432
```

### Step 5 — Apply the Prisma schema and generate the client

```bash
cd backend
npx prisma migrate dev     # applies existing migrations and regenerates the client
npx prisma generate        # safe to run on its own if the client is out of date
```

Migrations are already committed under `backend/prisma/migrations/`. `npx prisma migrate dev` brings a fresh database to the latest schema. To apply migrations without opening an interactive session (e.g. on a shared DB), use `npx prisma migrate deploy` followed by `npx prisma generate`.

### Step 6 — Start the backend

```bash
cd backend
npm run dev                # tsx watch src/index.ts
```

The backend listens on `http://localhost:3000` (or `$PORT`). Success prints `Backend listening on port 3000`.

### Step 7 — Start the frontend

Next.js defaults to port `3000` too, but the backend already occupies it and the backend's CORS origin is `http://localhost:3001`. Run the frontend on `3001`:

```bash
cd frontend
npm run dev -- -p 3001
```

The frontend is then at `http://localhost:3001`. (If you prefer another port, set `FRONTEND_URL` in `backend/.env` and `NEXT_PUBLIC_API_URL` in `frontend/.env.local` to match.)

### Step 8 — Verify the backend

```bash
curl http://localhost:3000/health
# {"status":"ok"}
```

### Step 9 — Verify the frontend

Open `http://localhost:3001`. You should be redirected to the login page (the app requires authentication for all pages except login/register).

### Step 10 — Run the application workflow

1. **Create an account** at `http://localhost:3001/register` (name, email, password ≥ 8 chars). All registered users get the `USER` role.
2. **Seed jobs** if the list is empty:

   ```bash
   cd backend
   npm run ingest:jobs      # inserts the 11 mock jobs (dedupes on title+client)
   npm run print:jobs       # optional: show persisted jobs
   ```

3. **Add profile data**: open Profile (`http://localhost:3001/profile`) and add skills and portfolio projects. Without skills/projects the pipeline still runs, but portfolio matching and fit scoring have less to work with.
4. **Browse jobs**: open `http://localhost:3001/jobs`, pick a job.
5. **Start an analysis**: click **Analyze Job**. The request is synchronous, so the page navigates to the results when it completes (typically tens of seconds with real LLM calls).
6. **Inspect results**: fit score with strengths/gaps, portfolio matches, research (with sources), and proposal cards. If Gemini is configured you will see two proposal cards (one per provider); otherwise one. Each card shows its provider, model, and a `Completed`/`Failed` badge.
7. **Admin**: admins get an extra *Admin* nav link for creating/editing/deleting jobs. Registration always creates `USER`; promote a user with SQL (`UPDATE "User" SET role='ADMIN' WHERE email='...';`) if you need admin access in local development.

## API

All routes are mounted in `backend/src/app.ts`. Authentication uses an HTTP-only `auth_token` cookie; protected routes return `401` without it and `403` for insufficient role or non-owned resources. JSON error bodies use `{ "error": "..." }`.

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | public | Liveness check → `{ "status": "ok" }` |
| `POST` | `/auth/register` | public | Create account. Body `{ name, email, password }`. Always `USER`. → `201` user or `409` duplicate email |
| `POST` | `/auth/login` | public | Sign in. Body `{ email, password }`. Sets cookie. → `200` user or `401` |
| `POST` | `/auth/logout` | public | Clear the auth cookie → `200` |
| `GET` | `/auth/me` | auth | Current user (`req.user.userId` from JWT) |
| `GET` | `/jobs` | public | Paginated job list. Query `page` (≥1), `limit` (1–50, default 10) |
| `GET` | `/jobs/:id` | public | Job by UUID → `400` invalid id, `404` missing |
| `GET` | `/jobs/:id/analysis` | auth | Latest analysis for the calling user on this job (research, fitAssessment, proposals, matches) |
| `POST` | `/jobs/:id/analyze` | auth + rate-limited | Run the pipeline. → `200 { analysisId, status: "COMPLETED" }` or `500 { analysisId, status: "FAILED", error }` |
| `GET` / `POST` | `/profile/me/skills` | auth | List / create a skill (`{ name }`) |
| `DELETE` | `/profile/me/skills/:skillId` | auth | Delete a skill |
| `GET` / `POST` | `/profile/me/portfolio-projects` | auth | List / create a project (`{ title, description?, url? }`) |
| `PUT` / `DELETE` | `/profile/me/portfolio-projects/:projectId` | auth | Update / delete a project |
| `GET` | `/users/me/memory` | auth | List the user's memory preferences |
| `PUT` | `/users/me/memory/:key` | auth | Create/update a preference. Body `{ value }` (1–2000 chars); key ≤ 100 chars |
| `DELETE` | `/users/me/memory/:key` | auth | Delete a preference |
| `POST` | `/admin/jobs` | admin | Create a job. Body `{ title, description, clientName, source }` |
| `PUT` | `/admin/jobs/:id` | admin | Partial update of a job |
| `DELETE` | `/admin/jobs/:id` | admin | Delete a job → `204` |

Legacy ownership-checked variants `/profile/:id/skills`, `/profile/:id/portfolio-projects`, and `/users/:id/memory` remain for backward compatibility. The acting identity always comes from the verified JWT, never from `:id` — `:id` is only a target for ownership checks (`403` if it does not match the caller).

### Pagination (`GET /jobs`)

```json
{
  "jobs": [ { "id": "...", "title": "...", "description": "...", "clientName": "...", "source": "..." } ],
  "total": 11,
  "page": 1,
  "totalPages": 2
}
```

`limit` is clamped to `MAX_LIMIT = 50`; non-numeric or out-of-range `page`/`limit` return `400`.

### Analysis results (`GET /jobs/:id/analysis`)

The response includes the `analysis` with nested `research`, `fitAssessment`, `analysisMatches` (each with its `portfolioProject`), and `proposals`. Each proposal is provider-scoped:

```json
{
  "id": "...",
  "analysisId": "...",
  "status": "COMPLETED",
  "research": { "summary": "...", "sources": [ { "title": "...", "url": "...", "snippet": "..." } ] },
  "fitAssessment": { "score": 82, "recommendation": "...", "strengths": ["..."], "gaps": ["..."] },
  "proposals": [
    { "provider": "groq", "model": "llama-3.3-70b-versatile", "content": "...", "status": "COMPLETED", "errorMessage": null },
    { "provider": "gemini", "model": "gemini-3.6-flash", "content": "", "status": "FAILED", "errorMessage": "Provider error: ..." }
  ]
}
```

A compatibility `proposal` field (first proposal) is included alongside `proposals` for older clients.

## AI / Agent Workflow

The **Supervisor** (`backend/src/agents/supervisor.ts`) is a deterministic orchestrator. All domain reasoning happens inside agent LLM calls. Every agent output is validated against a strict Zod schema before it is persisted.

**Execution order:**

1. **Stage 1 — Research + Portfolio (concurrent).** `Promise.allSettled` starts both agents together. If either rejects, the analysis is marked `FAILED` with a sanitized message (e.g. `Research stage failed; Portfolio matching failed`).
2. **Stage 2 — Fit Score.** Runs only after both Stage-1 agents settle successfully; it consumes job, skills, research, and portfolio matches. Result is persisted as a `FitAssessment`.
3. **Stage 3 — Writer (conditional).** Runs only when `fitScore >= 70`. Otherwise it is skipped and the analysis still completes.
4. The analysis is marked `COMPLETED`.

### Supervisor

- Responsibility: validate user + job exist, create the `Analysis(RUNNING)`, orchestrate the stages, persist every stage's output, and return a `FinalResult`.
- Concurrency: launches Research and Portfolio in parallel and joins both before continuing.
- Gating: skips the Writer when the fit score `< 70`.
- Failure: any analysis-level failure sets `status = FAILED` with a sanitized `errorMessage` (`safeErrorMessage` hides stack traces, keys, and `ECONNREFUSED`/`GROQ` strings).

### Research Agent

- Responsibility: produce a research summary for a job, using real web search to gather context.
- Inputs: `{ job: { id, title, description, clientName } }`.
- Behavior: a bounded **Observe → Reason → Decide → Act** loop (default `maxIterations = 5`). Each turn the LLM returns a Zod-validated decision — `{ action: "SEARCH_WEB", query, reason }` or `{ action: "FINISH", reason }`. On `SEARCH_WEB` it runs the DuckDuckGo `webSearch` tool with the LLM-chosen query, records results (or the failure message) as observations, and loops. On `FINISH` (or max iterations) it asks the LLM to synthesize `{ summary, sources[] }`.
- Output: `ResearchOutput` = `{ summary: string, sources: [{ title, url, snippet? }] }`.
- Validation: `ResearchActionSchema` (discriminated union) and `ResearchOutputSchema`, both `.strict()`.
- Fallback: a failed web search is recorded as an observation and the agent continues rather than aborting; hitting the iteration cap with gathered observations still synthesizes.
- Tools: `webSearch` (DuckDuckGo Instant Answer) — injectable for tests.
- Memory: none.
- Downstream: Fit Score Agent and Writer (via the persisted research row).

### Portfolio Agent

- Responsibility: choose which of the user's portfolio projects are relevant to the job.
- Inputs: `{ job, portfolioProjects[], skills? }`.
- Behavior: a candidate search (by default all of the user's projects) narrows the list; the LLM then picks genuinely relevant projects and explains why.
- Output: `{ matches: [{ portfolioProjectId, relevanceReason }] }` (may be empty).
- Validation: `PortfolioOutputSchema` (`.strict()`). The supervisor re-validates every match against the user's real project IDs before persisting.
- Memory: none.
- Downstream: Fit Score Agent, and the matches are persisted as `AnalysisPortfolioMatch` rows.

### Fit Score Agent

- Responsibility: score how well the freelancer fits the job and summarize strengths/gaps.
- Inputs: `{ job, skills?, research, portfolio }`.
- Output: `FitScoreOutput` = `{ score: 0–100, recommendation, strengths[], gaps[] }`.
- Validation: `FitScoreOutputSchema` (`.strict()`, integer score within 0–100, non-empty strengths/gaps).
- Memory: none.
- Downstream: Writer (gating condition `score >= 70`) and the `FitAssessment` row rendered in the UI.

### Writer Agent

- Responsibility: draft a tailored freelance proposal.
- Inputs: `{ userId, job, research, portfolio, fitScore, userMemory? }` — the supervisor builds **one shared context** after Fit Score, so every provider sees identical job/research/portfolio/fit-score/memory input.
- Output: `{ proposalText: string }`.
- Validation: `WriterOutputSchema` (`.strict()`).
- Prompt constraints: 3–5 paragraphs, opens with a brief introduction referencing the job/client, highlights relevant portfolio projects, addresses strengths and frames gaps proactively, uses research to show understanding, closes with a call to action, professional-but-personable tone, no generic filler.
- Memory: consumes the user's formatted `USER PROPOSAL PREFERENCES` (see [Memory System](#memory-system)); honors them unless they conflict with job requirements or verified portfolio data.
- Multi-provider: the supervisor runs one Writer pass per configured provider **in parallel** (`Promise.allSettled`) and persists each outcome as its own `Proposal` row. Groq is always used; Gemini is added when `GEMINI_API_KEY` is set.

## Memory System

ProposalPilot has a **persistent, key/value user memory** — structured preferences, not vector/RAG retrieval.

- **What it is**: `UserMemory` rows owned by a user, each `{ key, value }` with unique `(userId, key)`, so editing a preference updates it in place.
- **Where it is stored**: PostgreSQL, the `UserMemory` table (Prisma model in `backend/prisma/schema.prisma`).
- **How it is retrieved**: `MemoryStore.getAllForUser(userId)` (`PostgresMemoryStore`), newest first.
- **Which agent consumes it**: the Writer Agent. The supervisor builds memory context **once** after Fit Score and hands the same formatted string to every provider.
- **How it affects proposals**: formatted as a `USER PROPOSAL PREFERENCES` block injected into the Writer prompt with explicit instructions to apply the preferences **unless they conflict** with job requirements or verified portfolio information.
- **How it is managed**: `GET /users/me/memory`, `PUT /users/me/memory/:key`, `DELETE /users/me/memory/:key` (authenticated). There is no frontend UI for memory — the API is the management surface.

Per-analysis persistence (`Analysis`, `Research`, `FitAssessment`, `Proposal`, `AnalysisPortfolioMatch`) is history and is **never re-read as agent context**; `UserMemory` is the only store injected into an LLM stage across runs.

## Failure Handling

**Analysis-level failure** — a stage failure marks the whole `Analysis` as `FAILED`:

- Stage 1 (`Research` or `Portfolio` rejects, or web search never yields results): `status = FAILED`, `errorMessage` like `Research stage failed; Portfolio matching failed`.
- Stage 2 (Fit Score LLM/validation failure): `status = FAILED`, `errorMessage = "Fit assessment failed"`.
- Stage 3 (all writers fail): `status = FAILED`, `errorMessage = "Proposal generation failed"`.

API mapping: `User not found` / `Job not found` → `404`; other workflow failures → `500` with `{ analysisId, status: "FAILED", error }`. Response messages are sanitized (no stack traces, secrets, or `ECONNREFUSED`/`GROQ` text).

**Per-provider proposal failure** — independent of analysis status:

- Each provider outcome is persisted as its own `Proposal` row: `status = COMPLETED` (with `content`) or `FAILED` (empty `content`, `errorMessage` sanitized to ≤ 200 chars).
- A single failed provider does **not** fail the analysis; only when **every** provider fails does the analysis become `FAILED`.
- The results page renders one card per provider with a `Completed` / `Failed` badge and a friendly message (`frontend/src/lib/proposalErrors.ts`) that hides raw provider/connection details.

## Testing

**Framework:** Vitest 4 (backend only). The frontend has no automated tests.

**Location:** `backend/tests/**/*.test.ts` (globals enabled).

**Commands (from `backend/`):**

```bash
npm test                 # vitest run — full suite
npm run test:watch       # vitest — watch mode
npx vitest run --coverage   # coverage report (v8 provider, text/json/html reporters)
```

**Coverage:** `vitest.config.ts` schedules V8 coverage over `src/**/*.ts` with thresholds (statements/branches/functions/lines) of 70%. Thresholds are only enforced when coverage is enabled. Current suite: **23 test files, 320 tests, all passing** (verified against this branch).

**Frontend checks:** `cd frontend && npm run lint` (ESLint). There is no test runner configured for the frontend.

## Build / Production

**Backend:**

```bash
cd backend
npm run build            # tsc -p .  →  dist/
npm start                # node dist/index.js
```

**Frontend:**

```bash
cd frontend
npm run build            # next build
npm start                # next start (serves the production build)
```

**Deployment:** not configured. The repository contains no Dockerfile, Compose file, CI workflow, or hosting configuration — running in production means running these two processes (plus PostgreSQL) yourself.

## Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| Backend exits immediately / throws on start | Missing required env var. `env.ts` throws for missing `DATABASE_URL` and `JWT_SECRET`; `createGroqClientFromEnv()` throws for missing `GROQ_API_KEY`. Fill `backend/.env`. |
| `PrismaClientInitializationError` / connection refused | PostgreSQL is not running or `DATABASE_URL` is wrong. Verify with `pg_isready -h localhost -p 5432`, then `npx prisma migrate dev`. |
| Prisma client is out of sync with the schema | Run `npx prisma generate` (and `npx prisma migrate dev` if columns are missing). |
| `Job_title_clientName_key` violation or duplicate jobs | The unique index is expected — `npm run ingest:jobs` reports such records as duplicates rather than errors. |
| `429 Too Many Requests` on analyze | Rate-limited: `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX` (default 10 per minute). Wait or raise the limit. |
| Analysis fails during LLM stages | Verify the API keys (Groq is required) and that the network can reach the provider. A `FAILED` proposal card with a friendly message is expected per-provider behavior. |
| Frontend can't reach the backend | Check `NEXT_PUBLIC_API_URL` matches the backend; the browser also enforces CORS, so `FRONTEND_URL` in `backend/.env` must match the frontend origin (default `http://localhost:3001`). |
| Frontend and backend port conflict | Both default to 3000. Run the frontend with `npm run dev -- -p 3001` (see Step 7) or change `PORT` in `backend/.env`. |
| `401 Authentication required` on page load | No valid `auth_token` cookie. Register/login at `/register` and `/login`. |
| `Invalid email or password` | Credentials don't match; passwords are hashed with bcrypt, so they cannot be recovered from the DB. |

## Contributing

Follow the normal Git workflow on feature branches and include unit/integration tests where appropriate. Target code stays in `backend/` and `frontend/`. This README and `prompts.md` describe verified state only — if a claim here disagrees with the code, the code wins.