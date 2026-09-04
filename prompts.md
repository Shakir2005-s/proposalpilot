# ProposalPilot — AI interaction log

This file is a history and implementation guide for the ProposalPilot project, kept honest against the repository. The code in `backend/` and `frontend/` is the source of truth. Whenever a claim here disagrees with the code, the code wins.

Status conventions used below:

- **Implemented** — working code exists and, where indicated, verification was performed.
- **Partial / Scaffolded** — structure exists but the full behavior does not.
- **Superseded** — was implemented as described at the time, later replaced by a newer design.

> Verification note: on 2026-08-28 a documentation audit ran `npm test` (7 test files, 172 tests passing), `npx tsc -p . --noEmit` in `backend`, and `npx tsc --noEmit` in `frontend`. Those results are referenced in the entries below as *audit-verified*. The research agent refactor in Phase 4 raised the count to 182 tests; the user-memory work in Phase 5 raised it to 210 tests across 9 files.

---

## Phase 1 — Scaffold and stubbed baseline (2026-08-23 → 2026-08-26)

These prompts are the original scaffold sequence. They produced a working-but-stubbed baseline: real API + persistence, but agent modules and the LLM gateway were deterministic placeholders. Much of Phase 1 was later superseded by the Phase 2 work (real agents + real Groq), so older "stub" claims below describe an earlier state, not the current one.

### Step 1 — Scaffold the repository (2026-08-23)

**Prompt / Objective**

Before writing code, review the supplied ER and component diagrams and confirm the data model and system boundaries. Create:

```text
proposalpilot/
├── backend/   # Express, TypeScript, Prisma, PostgreSQL
├── frontend/  # Next.js App Router, TypeScript
└── prompts.md
```

Requirements:

- Create a `package.json` and `tsconfig.json` for each application.
- Use TypeScript throughout and `tsx` for backend local development.
- Add structure only; do not add business or agent logic yet.
- Do not install agent or LLM dependencies yet.
- List every created file and why it exists.

**Outcome**

- Repo initialized with `backend/`, `frontend/`, and `prompts.md`. Commit `3b65686 chore: initialize proposalpilot repo structure`.
- Structure only; no business logic.

**Files/Areas Affected**

- `backend/`, `frontend/`, `.gitignore`

**Verification**

- Repository structure present; scaffold commits created.

### Step 2 — Create the Prisma schema (2026-08-26)

**Prompt / Objective**

Translate the supplied ER diagram into `backend/prisma/schema.prisma`.

Requirements:

- Use these model names exactly: `User`, `Skill`, `PortfolioProject`, `Job`, `Analysis`, `Research`, `FitAssessment`, `Proposal`, and `AnalysisPortfolioMatch`.
- Preserve every relation and cardinality from the diagram.
- `Research`, `FitAssessment`, and `Proposal` are optional one-to-one relations from `Analysis`.
- `AnalysisPortfolioMatch` is the join table between `Analysis` and `PortfolioProject`.
- Add timestamps only where the diagram requires them.
- If the diagram is ambiguous, ask a question instead of inventing fields.
- Show the schema for review before running a migration.

**Outcome**

- Schema created with all nine models and the expected relations. Initial migration `20260825075751_init` generated.
- **Audit finding (2026-08-28):** the schema declares `@@unique([title, clientName])` on `Job`, but the initial migration SQL does not create that index. This drift is unresolved (see README "Known discrepancies").

**Files/Areas Affected**

- `backend/prisma/schema.prisma`, `backend/prisma/migrations/20260825075751_init/migration.sql`

**Verification**

- `npx prisma migrate` applied successfully against a local database; later migration history is consistent (audit-verified).

### Step 3 — Build the jobs API (2026-08-26)

**Prompt / Objective**

Create the basic Express application and jobs endpoints:

```text
src/app.ts
src/index.ts
src/routes/jobs.ts
src/controllers/jobs.controller.ts
src/services/jobs.service.ts
```

Endpoints: `GET /jobs`, `GET /jobs/:id`.

Requirements:

- Keep routes thin; use controllers and services.
- `app.ts` configures Express, CORS, JSON parsing, routers, and centralized error handling. It must not call `listen`.
- `index.ts` reads `PORT` and starts the server.
- Validate IDs before Prisma queries.
- Return `400` for malformed IDs and `404` for a missing job.
- Log real database errors server-side without exposing details to clients.
- Run TypeScript checks and lint if available.

**Outcome**

- Jobs API implemented as specified and still in use. Commit `683adac feat(backend): scaffold Express app with stubbed jobs and analysis routes`.

**Files/Areas Affected**

- `backend/src/app.ts`, `src/index.ts`, `src/routes/jobs.ts`, `src/controllers/jobs.controller.ts`, `src/services/jobs.service.ts`, `src/middleware/*`

**Verification**

- `GET /jobs` and `GET /jobs/:id` behave as documented (audit-verified against current controller/tests).

### Step 4 — Add mock job ingestion (2026-08-26)

**Prompt / Objective**

Create `src/workers/mockJobsApi.ts` and `src/workers/jobIngestionWorker.ts`.

Requirements:

- The mock API returns 10–15 realistic hardcoded job postings with `title`, `description`, `clientName`, and `source`.
- Do not call external services.
- Validate each record with Zod.
- Skip and log invalid records without stopping the full run.
- Trim text fields and lowercase `source`.
- Deduplicate by `title` and `clientName` before inserting.
- Export `runJobIngestion()` for one testable ingestion pass; do not schedule cron work yet.
- Add an `ingest:jobs` script.
- Run it against a development or test database and report the created rows.

**Outcome**

- Ingestion worker and mock source (11 jobs) implemented; `ingest:jobs` script added. Commit `6dde0d3 feat(backend): add job ingestion worker and mock job source for local development`.
- **Audit note:** dedupe relies on the `Job` unique index, which is missing from the applied migration (see Step 2 outcome).

**Files/Areas Affected**

- `backend/src/workers/jobIngestionWorker.ts`, `backend/src/workers/mockJobsApi.ts`, `backend/package.json`

**Verification**

- `npm run ingest:jobs` and `npm run print:jobs` run (audit-verified scripts exist and are wired).

### Step 5 — Add the stubbed analysis API (2026-08-26) — *Superseded*

**Prompt / Objective**

Create `src/routes/analysis.ts`, `src/controllers/analysis.controller.ts`, `src/services/analysis.service.ts`. Endpoint: `POST /jobs/:id/analyze`.

Requirements:

- Validate `:id` before querying Prisma; `400` malformed, `404` missing job.
- When the job exists, return `{ "status": "stubbed", "jobId": "<job id>", "message": "agent pipeline not yet implemented" }`.
- Keep the controller thin; do not call agents/LLMs, create an `Analysis`, or implement auth in this step.

**Outcome**

- Stubbed analysis API added with the specified response.
- **Superseded on 2026-08-28:** the analyze endpoint now runs the full agent pipeline and persists analysis results (see Phase 2). The old `mock-job-1` / stubbed flow no longer exists.

**Files/Areas Affected**

- `backend/src/routes/analysis.ts`, `backend/src/controllers/analysis.controller.ts`, `backend/src/services/analysis.service.ts`

**Verification**

- Stub response verified at the time; behavior no longer present in the current codebase.

### Step 6 — Rate-limit analysis requests (2026-08-26)

**Prompt / Objective**

Create `src/middleware/rateLimiter.ts` using `express-rate-limit`.

Requirements:

- Apply the limiter only to `POST /jobs/:id/analyze`.
- Do not globally rate-limit the application.
- Keep its configuration separate from controllers and services.
- Use development-friendly defaults and environment variables where supported.
- Verify both the normal route and the rate-limit response.

**Outcome**

- Rate limiter implemented and applied to `POST /jobs/:id/analyze`. Configurable via `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX` (defaults 60000 / 10).

**Files/Areas Affected**

- `backend/src/middleware/rateLimiter.ts`, `backend/src/routes/analysis.ts`, `backend/src/config/env.ts`

**Verification**

- Limiter still wired to the analyze route (audit-verified).

### Step 7 — Create the agent-layer stubs (2026-08-26) — *Superseded*

**Prompt / Objective**

Reuse the existing `createAgent` pattern and LLM utility structure. Create `src/agents/researchAgent.ts`, `portfolioAgent.ts`, `fitScoreAgent.ts`, `writerAgent.ts`, `supervisor.ts`.

Requirements:

- Give every agent a specific system prompt describing its future responsibility.
- Use deterministic stub tools only; do not make real web-search or portfolio-service calls.
- Run research and portfolio agents in parallel, then fit score, then writer.
- Export `runProposalPilot(jobId: string)` for direct testing.
- Add a TODO where fit-score output validation will be added later.
- Validate `GROQ_API_KEY` at startup and never log API keys or full prompts.
- Do not replace the stub analysis API in this step.
- Run the supervisor against one seeded mock job and report the agent order.

**Outcome**

- Five-agent runner scaffolded under `src/agents/` with deterministic/stubbed behavior, including a generic `createAgent` runner. Commit `099f8bb feat(backend): scaffold five-agent runner`.
- **Superseded on 2026-08-28:** agents were reimplemented to make real LLM calls with strict Zod output validation; `createProposalPilot({ llm })` no longer takes only a `jobId` (it now requires `jobId` and `userId`). The parallel order (research + portfolio → fit → writer) was kept.

**Files/Areas Affected**

- `backend/src/agents/*`

**Verification**

- Stub order verified at the time; the generic `createAgent` runner remains in the repo but is unused by the live agents (audit finding).

### Step 8 — Build the frontend job flow (2026-08-26)

**Prompt / Objective**

Create the App Router frontend pages `src/app/jobs/page.tsx`, `src/app/jobs/[id]/page.tsx`, `src/lib/api.ts`.

Requirements:

- Use the shared API client; do not scatter raw `fetch` calls through components.
- List jobs from `GET /jobs`; show details from `GET /jobs/:id`.
- Include an Analyze button calling `POST /jobs/:id/analyze` that displays the current response.
- Handle loading and error states on both pages.
- Do not build portfolio upload yet.
- Verify the job list and analysis flow against the backend.

**Outcome**

- Jobs list and job detail pages with an Analyze button implemented via `src/lib/api.ts`. The frontend was migrated from the Pages Router to the App Router in the same stretch (commit `0c3cdfd refactor(frontend): migrate from Pages Router to App Router`).
- Later expanded on 2026-08-28 with a full results experience (Phase 2 Step 6).

**Files/Areas Affected**

- `frontend/src/app/jobs/**`, `frontend/src/lib/api.ts`, `frontend/src/components/AnalyzeButton.tsx`

**Verification**

- Pages reachable and wired to the backend (audit-verified current routes/components).

### Step 9 — Review before the next phase (2026-08-26)

**Prompt / Objective**

Do not modify files during this review. Check route/controller/service separation, Prisma usage and ID validation, centralized error handling, rate limiting scope, environment configuration/types/circular dependencies/duplication, and whether the architecture can support the future agent pipeline without a major rewrite. Document the full request flow for `GET /jobs`, `GET /jobs/:id`, and `POST /jobs/:id/analyze`; report issues, severity, fixes, and readiness.

**Outcome**

- Architecture overview, tech stack rationale, and prompts log committed (`2acc0b6 docs: add architecture overview, tech stack rationale, and prompts log`). The later agent pipeline required an LLM provider abstraction but no rewrite of the API/DB layer.

**Files/Areas Affected**

- `README.md`, `prompts.md`, `backend/.env.example`, root `.gitignore`

**Verification**

- Review documented; conclusions superseded where noted in Phase 2.

---

## Phase 2 — P0 / core AI feature (2026-08-28)

This phase replaced the stubbed baseline with a real, persistent analysis pipeline. All six commits are present on the `week6-core-feature` branch; the working tree was clean at audit time. Each entry below is grounded in the commit message and the current code.

### 1. Persist the workflow lifecycle and failure state

**Prompt / Objective**

Implement the persisted `Analysis` lifecycle: create a `RUNNING` analysis, mark it `COMPLETED` on success or `FAILED` with a sanitized `errorMessage` on failure, and persist per-stage results.

**Outcome**

- Added `Analysis.errorMessage` via migration `20260826000000_add_analysis_error_message`.
- Supervisor now: validates user + job, creates `Analysis(RUNNING)`, persists `Research`, validated `AnalysisPortfolioMatch` rows, `FitAssessment`, and optionally a `Proposal`, then marks `COMPLETED`/`FAILED`.
- Errors are sanitized (`safeErrorMessage`) so stack traces, keys, and `ECONNREFUSED`/"GROQ" strings never reach clients.

**Files/Areas Affected**

- `backend/prisma/schema.prisma`, `backend/prisma/migrations/20260826000000_add_analysis_error_message/migration.sql`, `backend/src/agents/supervisor.ts`, `backend/src/services/analysis.service.ts` (legacy)

**Verification**

- Commit `ae74b74 feat(analysis): persist workflow lifecycle and failure state`; behavior covered by `supervisor.test.ts` (audit-verified).

### 2. Implement the AI-powered analysis pipeline stages

**Prompt / Objective**

Replace the deterministic agent stubs with real LLM-driven stages while keeping the deterministic supervisor orchestration (parallel research + portfolio, join, fit score, writer) and strict Zod output validation.

**Outcome**

- `researchAgent` builds up to 3 queries, runs the DuckDuckGo `webSearch` tool, and has the LLM synthesize `{ summary, sources[] }` validated by `ResearchOutputSchema` (`.strict()`).
- `portfolioAgent` filters portfolio/skills and has the LLM pick matches as `{ matches: [{ portfolioProjectId, relevanceReason }] }`; ownership is re-validated by the supervisor against the user's real projects.
- `fitScoreAgent` produces `{ score(0–100), recommendation, strengths[], gaps[] }` via `FitScoreOutputSchema`.
- `writerAgent` produces `{ proposalText }` via `WriterOutputSchema`; runs only when `fitScore >= 70`.
- Generic `createAgent` runner from Phase 1 is not used by these agents.

**Files/Areas Affected**

- `backend/src/agents/researchAgent.ts`, `portfolioAgent.ts`, `fitScoreAgent.ts`, `writerAgent.ts`, `backend/src/tools/webSearch.ts`

**Verification**

- Commit `7448708 feat(agents): implement AI-powered analysis pipeline stages`; each agent has a dedicated test file (audit-verified).

### 3. Integrate Groq through the LLM provider interface

**Prompt / Objective**

Introduce a provider-neutral `LLMProvider` contract and a real Groq implementation behind it; wire dependencies in a composition root so agents no longer depend on `GroqClient` directly.

**Outcome**

- `LLMProvider` interface and `LLMResponse`/`Logger` types in `backend/src/llm/types.ts`.
- `GroqClient implements LLMProvider` makes real `groq-sdk` calls (default `llama-3.3-70b-versatile`, 30s timeout, `maxRetries: 0`), reading `GROQ_API_KEY` / optional `GROQ_MODEL`. **Not a stub.** Creating it without a key throws.
- Composition root `backend/src/composition/proposalPilot.ts` creates `createGroqClientFromEnv()` and builds `createProposalPilot({ llm })`, exporting `runProposalPilot(id, userId)`.
- No agent imports `GroqClient`; supply is constructor-injected.

**Files/Areas Affected**

- `backend/src/llm/types.ts`, `backend/src/llm/GroqClient.ts`, `backend/src/composition/proposalPilot.ts`, `backend/src/agents/*`, `backend/.env.example`

**Verification**

- Commit `dd18859 feat(llm): integrate Groq through the LLM provider interface`; `groqClient.test.ts` covers provider behavior and key handling; `writerAgent.test.ts` asserts source-level independence from `GroqClient` (audit-verified).

### 4. Add an API to retrieve persisted analysis results

**Prompt / Objective**

Expose completed analyses so the frontend can render results.

**Outcome**

- Added `GET /jobs/:id/analysis` returning the latest analysis for a job with `research`, `fitAssessment`, `proposal`, and `analysisMatches` (including their `portfolioProject`). `404` when the job or analysis is absent.

**Files/Areas Affected**

- `backend/src/controllers/jobs.controller.ts`, `backend/src/routes/jobs.ts`

**Verification**

- Commit `06808ee feat(jobs): add API to retrieve persisted analysis results` (audit-verified current code).

### 5. Cover workflow orchestration and API behavior with tests

**Prompt / Objective**

Add tests for the supervisor orchestration, agent behavior, Groq provider behavior, and the analyze API so the new workflow is regression-guarded.

**Outcome**

- Seven Vitest test files added under `backend/tests/`: `supervisor`, `researchAgent`, `portfolioAgent`, `fitScoreAgent`, `writerAgent`, `groqClient`, and `analysis.controller`.
- Coverage includes parallel execution, ordering, persistence, failure/error sanitization, portfolio ownership validation, Zod schema guards, and provider independence.

**Files/Areas Affected**

- `backend/tests/**`, `backend/vitest.config.ts`, `backend/package.json`

**Verification**

- Commit `78ffb99 test(analysis): cover workflow orchestration and API behavior`. Audit-verified: `npm test` → **7 files / 172 tests passing**; `npx tsc -p . --noEmit` clean in `backend`.

### 6. Add an end-to-end job analysis and results experience to the frontend

**Prompt / Objective**

Complete the user flow: analyze a job and render the persisted research, fit assessment, portfolio matches, and proposal.

**Outcome**

- Added the results experience: `AnalyzeButton` posts to `POST /jobs/:id/analyze` (identity now comes from the authenticated session cookie, not a `NEXT_PUBLIC_DEFAULT_USER_ID`, which was removed) and routes to results on completion; `ResultsContent` renders `RUNNING` / `FAILED` / `COMPLETED` states plus `FitScoreCard`, `PortfolioMatchesSection`, `ResearchSection`, and `ProposalSection` (with copy-to-clipboard).

**Files/Areas Affected**

- `frontend/src/app/jobs/[id]/results/page.tsx`, `frontend/src/components/*`, `frontend/src/lib/api.ts`, `frontend/src/lib/types.ts`, `frontend/.env.example`

**Verification**

- Commit `333e31d feat(frontend): add end-to-end job analysis and results experience`. Audit-verified: `npx tsc --noEmit` clean in `frontend`. No frontend automated tests exist yet.

## Week 7 — Live Multi-Model Comparison (Groq + Gemini) — Implementation Notes (2026-09-04)

This entry documents the Week 7 feature: running the same Writer context against two different LLM providers (Groq and Gemini) and persisting both proposals for comparison.

Summary of changes:

- Composition: `backend/src/composition/proposalPilot.ts` now optionally initializes a Gemini client when `GEMINI_API_KEY` is present and passes it as `secondaryLlm` into `createProposalPilot`. This preserves the default Groq-only behavior when Gemini is not configured.
- Supervisor: `backend/src/agents/supervisor.ts` already supported multiple writer providers; it runs the writers in parallel and persists each successful proposal with `provider` and `model` fields.
- Gemini provider: `backend/src/llm/GeminiClient.ts` implements `LLMProvider` and mirrors `GroqClient` patterns (timeouts, retries, error wrapping). It uses `GEMINI_API_KEY` and `GEMINI_MODEL` environment variables.
- Prisma: `backend/prisma/schema.prisma` already declares `provider` and `model` on the `Proposal` model. A migration SQL file was added at `backend/prisma/migrations/20260904000000_add_proposal_provider_model/migration.sql` to add these columns to the DB. Apply this migration locally with `npx prisma migrate dev` or `npx prisma migrate deploy` as appropriate.
- Frontend: `frontend/src/components/ResultsContent.tsx` already supports rendering multiple proposals and displays `provider` and `model` metadata. No UI rewrite needed.
- Tests: Added and updated tests to cover model comparison behavior (`backend/tests/modelComparison.test.ts`). Full backend test run passes: `npm test` → all tests green.

Notes & next steps:

- The migration SQL was added to the repo; the developer must run the Prisma migration and `npx prisma generate` locally to synchronize the generated client with the schema. If Prisma cannot be installed in your environment, apply the SQL manually to your Postgres instance.
- The composition root intentionally guards Gemini initialization so tests and local runs without Gemini keys continue to work.
- Logging: writer start/complete logs include provider/model information via the existing agent logs.

Files touched (high level):

- `backend/src/composition/proposalPilot.ts`
- `backend/src/llm/GeminiClient.ts` (provider implementation)
- `backend/prisma/migrations/20260904000000_add_proposal_provider_model/migration.sql`
- `backend/tests/modelComparison.test.ts` (covers dual-provider persistence)

Verification commands used locally during implementation:

```bash
# Run backend unit tests
cd backend
npm test

# Apply migrations locally (developer machine)
cd backend
npx prisma migrate dev --name add-proposal-provider-model
npx prisma generate
```

If you want, I can open a PR with these changes and include a short deployment note showing how to apply the migration in CI. 

---

## Phase 3 — Documentation audit (2026-08-28)

**Prompt / Objective**

Audit the repository against the current README and prompts, then update documentation so every claim matches verified code. Do not modify application source.

**Outcome**

- README rewritten: removed claims that Groq/agents were stubbed, that OpenRouter was active, that `mock-job-1` was accepted by the analyze endpoint, and that analysis persistence/tests were future work. Added an implementation-status table, verified API documentation, environment variables, agent workflow, LLM/database architecture, hardware-independent roadmap, and known discrepancies (e.g. `Job` unique index missing from the initial migration, unused `createAgent`/`retry`/`analysis.service`).
- This file converted from a stub-only prompt sequence into a full interaction log with honest status markers, including this entry.

**Files/Areas Affected**

- `README.md`, `prompts.md`

**Verification**

- `git diff --check` clean; `npm test` (172/172) and both `tsc --noEmit` runs pass.
---

## Phase 4 — Genuinely agentic Research Agent (2026-08-31)

**Prompt / Objective**

Convert the Research Agent from a deterministic, fixed-query stage into a genuinely agentic, tool-using agent with a bounded LLM-directed loop. The LLM must decide what information it needs, whether web search is needed, what to search for, whether the gathered information is sufficient, and when to stop. The change must stay bounded (no infinite loops), preserve the existing supervisor's deterministic orchestration and the parallel Research + Portfolio execution, keep the `LLMProvider` abstraction (no direct `GroqClient` dependency inside the agent), and keep the Research output contract (`{ summary, sources[] }`) compatible with downstream stages.

**Outcome**

- Replaced the deterministic `buildSearchQueries` + hardcoded `for` loop in `backend/src/agents/researchAgent.ts` with a bounded **Observe → Reason → Decide → Act** loop:
  1. The agent starts from the Job (title, description, clientName) as its initial observation and goal.
  2. Each iteration it asks the LLM for a **structured decision** validated by a Zod discriminated union (`ResearchActionSchema`): either `{ action: "SEARCH_WEB", query, reason }` or `{ action: "FINISH", reason }`.
  3. On `SEARCH_WEB`, the agent validates the query (non-empty, ≤ 300 chars via the schema), calls the existing `webSearch` tool, records the results (or the failure message) as an observation, and returns to the decision loop.
  4. On `FINISH`, the loop stops and the gathered observations are handed to the LLM, which synthesizes the final `{ summary, sources[] }` validated against the unchanged `ResearchOutputSchema`.
- Bounded execution: `maxIterations` defaults to 5 (`DEFAULT_MAX_ITERATIONS`), injectable at factory time and surfaced to the LLM in the decision prompt. If the limit is reached, the agent synthesizes from whatever observations it gathered; if the limit is reached with zero observations it fails with a clear error. Web-search failures are recorded as observations and the loop continues rather than aborting immediately.
- The final output contract is unchanged, so the supervisor, persistence, and fit-score/writer stages are untouched. The deterministic supervisor still orchestrates sequencing; only the Research agent's internal search decisioning became LLM-directed.
- `backend/tests/researchAgent.test.ts` rewritten and expanded. Coverage for `researchAgent.ts` is now 100% statements/lines/functions.

**Files (source of truth in `backend/`)**

- `backend/src/agents/researchAgent.ts` — the agentic loop implementation.
- `backend/tests/researchAgent.test.ts` — rewritten suite: FINISH-immediately, SEARCH_WEB, search→FINISH, multiple searches, max-iteration limit, invalid decisions, web-search failure, query validation, and the unchanged output contract.

**Verification**

- `npm run build` (tsc -p .) clean. `npm test` → **7 files / 182 tests passing** (up from 172). `npx prisma validate` → schema valid. `git diff --check` clean.
- `npx vitest run --coverage --coverage.include='src/agents/researchAgent.ts'` → 100% statements / 100% lines / 100% functions, 92.3% branches for `researchAgent.ts`.
- The supervisor still runs Research and Portfolio in parallel and Fit Score waits on both (unchanged `Promise.allSettled` logic; existing `supervisor.test.ts` continues to pass untouched).

**Honest scope note**

This makes the **Research agent's internal search planning** agentic (LLM-directed decisions, tool invocation, iteration, stopping). It does **not** make the entire ProposalPilot workflow an autonomous multi-agent system: the supervisor remains a deterministic orchestrator and the portfolio/fit-score/writer stages are unchanged single-shot LLM calls. No agent memory layer was added (out of scope, still deferred).

## Phase 5 — Reusable user memory for the Writer (2026-08-31)

**Prompt / Objective**

Add a meaningful persistent memory layer: a PostgreSQL-backed store of user preferences/context that is retrieved and injected into the Writer's prompt before proposal generation. The memory must actually shape the proposal (not just be stored), the `LLMProvider` abstraction and composition-root wiring must be preserved (no second LLM provider), the Writer must depend on a `MemoryStore` interface rather than Prisma directly, the deterministic supervisor + parallel Research/Portfolio must stay intact, and the Task-1 agentic Research loop must not regress.

**Outcome**

- Added a `UserMemory` Prisma model: `id`, `userId` (FK to `User`), `key`, `value`, `createdAt`, `updatedAt`, with `@@unique([userId, key])` so each preference updates in place. Migration `20260831000000_add_user_memory` creates the table + unique index + FK (created manually because no local DB is reachable — `prisma validate` / `prisma generate` succeed; `migrate deploy` was not run).
- New memory abstraction in `backend/src/memory/`: `types.ts` (the `MemoryStore` interface + `MemoryUpsert`), `PostgresMemoryStore.ts` (`createPostgresMemoryStore`) with scoped queries and an upsert on `userId_key`, and `formatMemory.ts` (`formatMemoryForPrompt`) that renders a `USER PROPOSAL PREFERENCES` block or an empty string.
- Writer integration: `createWriterAgent({ llm, memory? })`; `WriterInput` now carries `userId`. Immediately before the LLM call the Writer retrieves `getAllForUser(payload.userId)` and injects the formatted preferences into the prompt, with a safe default (`No saved user preferences.`) when memory is absent/empty. The instructions tell the LLM to honor the preferences unless they conflict with job requirements or verified portfolio information. `memory` is optional so existing tests/tests without a store still pass.
- Wiring through the deterministic supervisor: `createProposalPilot({ llm, memory? })` passes `memory` to the Writer and forwards `userId` in the writer payload. The composition root builds `createPostgresMemoryStore()` and injects it — preserving the `Agents → LLMProvider ← GroqClient` shape.
- Preference management API on `/users/:id`: `GET /memory`, `PUT /memory/:key` (`{ value }`, 1–2000 chars), `DELETE /memory/:key`; controller/service validate the `userId` UUID and 404 when the user is missing. No frontend UI added.
- Tests: `backend/tests/memory.test.ts` (store CRUD, upsert semantics, user isolation, prompt formatting), `backend/tests/memory.controller.test.ts` (API validation/404s), Writer memory-injection tests in `writerAgent.test.ts`, and a supervisor e2e assertion that `userId` reaches the Writer's payload (proving user-scoped memory retrieval).

**Files (source of truth in `backend/`)**

- `backend/prisma/schema.prisma` + `backend/prisma/migrations/20260831000000_add_user_memory/migration.sql` — `UserMemory` model and manual migration.
- `backend/src/memory/{types.ts,PostgresMemoryStore.ts,formatMemory.ts,index.ts}` — memory abstraction and Postgres implementation.
- `backend/src/agents/writerAgent.ts`, `backend/src/agents/supervisor.ts`, `backend/src/composition/proposalPilot.ts` — Writer retrieval + prompt injection, supervisor wiring, composition root.
- `backend/src/{services/memory.service.ts,controllers/memory.controller.ts,routes/users.ts,app.ts}` — preference API.
- `backend/tests/{memory.test.ts,memory.controller.test.ts,writerAgent.test.ts,supervisor.test.ts}` — new + updated tests.

**Verification**

- `npm run build` (tsc -p .) clean. `npm test` → **9 files / 210 tests passing** (up from 182). `npx prisma validate` → schema valid. `git diff --check` clean.
- `npx vitest run --coverage --coverage.include='src/memory/**'` → 100% statements / branches / functions / lines. `src/agents/writerAgent.ts` → 100% statements / lines / functions, 96.87% branches. `src/controllers/memory.controller.ts` → 79.48% statements.
- The Task-1 agentic Research loop and the supervisor's parallel Research + Portfolio execution are unchanged; their existing tests continue to pass untouched.

**Honest scope note**

Memory is structured key/value preferences (explicitly set by the user), not vector/RAG retrieval. It intentionally does not auto-ingest past proposals — only stable, explicitly managed preferences are stored and later injected, and the Writer is told to defer to job/portfolio evidence when the two conflict. Arbitrary previous outputs are not treated as memory.
