# ProposalPilot implementation prompts

Use these prompts in order. Each prompt builds on the previous one. This is a history and implementation guide; the code in `backend/` and `frontend/` remains the source of truth.

## Step 1 — Scaffold the repository

Before writing code, review the supplied ER and component diagrams and confirm the data model and system boundaries.

Create:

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

## Step 2 — Create the Prisma schema

Translate the supplied ER diagram into `backend/prisma/schema.prisma`.

Requirements:

- Use these model names exactly: `User`, `Skill`, `PortfolioProject`, `Job`, `Analysis`, `Research`, `FitAssessment`, `Proposal`, and `AnalysisPortfolioMatch`.
- Preserve every relation and cardinality from the diagram.
- `Research`, `FitAssessment`, and `Proposal` are optional one-to-one relations from `Analysis`.
- `AnalysisPortfolioMatch` is the join table between `Analysis` and `PortfolioProject`.
- Add timestamps only where the diagram requires them.
- If the diagram is ambiguous, ask a question instead of inventing fields.
- Show the schema for review before running a migration.

## Step 3 — Build the jobs API

Create the basic Express application and jobs endpoints.

```text
src/app.ts
src/index.ts
src/routes/jobs.ts
src/controllers/jobs.controller.ts
src/services/jobs.service.ts
```

Endpoints:

```http
GET /jobs
GET /jobs/:id
```

Requirements:

- Keep routes thin; use controllers and services.
- `app.ts` configures Express, CORS, JSON parsing, routers, and centralized error handling. It must not call `listen`.
- `index.ts` reads `PORT` and starts the server.
- Validate IDs before Prisma queries.
- Return `400` for malformed IDs and `404` for a missing job.
- Log real database errors server-side without exposing details to clients.
- Run TypeScript checks and lint if available.

## Step 4 — Add mock job ingestion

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

## Step 5 — Add the stubbed analysis API

Create:

```text
src/routes/analysis.ts
src/controllers/analysis.controller.ts
src/services/analysis.service.ts
```

Endpoint:

```http
POST /jobs/:id/analyze
```

Requirements:

- Validate `:id` before querying Prisma.
- Return `400` for malformed IDs and `404` when the job is absent.
- When the job exists, return:

```json
{
  "status": "stubbed",
  "jobId": "<job id>",
  "message": "agent pipeline not yet implemented"
}
```

- Keep the controller thin and use centralized error handling.
- Do not call agents or LLMs, create an `Analysis` record, or implement authentication in this step.

## Step 6 — Rate-limit analysis requests

Create `src/middleware/rateLimiter.ts` using `express-rate-limit`.

Requirements:

- Apply the limiter only to `POST /jobs/:id/analyze`.
- Do not globally rate-limit the application.
- Keep its configuration separate from controllers and services.
- Use development-friendly defaults and environment variables where supported.
- Verify both the normal route and the rate-limit response.

## Step 7 — Create the agent-layer stubs

Reuse the existing `createAgent` pattern and LLM utility structure. Create:

```text
src/agents/researchAgent.ts
src/agents/portfolioAgent.ts
src/agents/fitScoreAgent.ts
src/agents/writerAgent.ts
src/agents/supervisor.ts
```

Requirements:

- Give every agent a specific system prompt describing its future responsibility.
- Use deterministic stub tools only; do not make real web-search or portfolio-service calls.
- Run research and portfolio agents in parallel, then fit score, then writer.
- Export `runProposalPilot(jobId: string)` for direct testing.
- Add a TODO where fit-score output validation will be added later.
- Validate `GROQ_API_KEY` at startup and never log API keys or full prompts.
- Do not replace the stub analysis API in this step; endpoint integration is a later task.
- Run the supervisor against one seeded mock job and report the agent order.

## Step 8 — Build the frontend job flow

Create the App Router frontend pages:

```text
src/app/jobs/page.tsx
src/app/jobs/[id]/page.tsx
src/lib/api.ts
```

Requirements:

- Use the shared API client; do not scatter raw `fetch` calls through components.
- List jobs from `GET /jobs`.
- Show job details from `GET /jobs/:id`.
- Include an Analyze button that calls `POST /jobs/:id/analyze` and displays the current response.
- Handle loading and error states on both pages.
- Do not build portfolio upload yet; it is future scope.
- Verify the job list and analysis flow against the backend.

## Step 9 — Review before the next phase

Do not modify files during this review. Check:

1. Route, controller, and service separation.
2. Prisma client usage and ID validation before database calls.
3. Centralized error handling and safe client responses.
4. Rate limiting only on `POST /jobs/:id/analyze`.
5. Environment configuration, TypeScript types, circular dependencies, and unnecessary duplication.
6. Whether the architecture can support the future five-agent pipeline without a major rewrite.

For `GET /jobs`, `GET /jobs/:id`, and `POST /jobs/:id/analyze`, document the full request flow. Report issues, severity, recommended fixes, and readiness for the next phase.
