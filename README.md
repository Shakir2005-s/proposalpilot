# ProposalPilot

## Overview

ProposalPilot is a prototype agent-driven assistant that helps generate short proposals for job postings. The Phase 3 repository implements a backend API, a simple Next.js frontend, an ingestion worker for seeding jobs, and an in-process supervisor that coordinates deterministic, stubbed agent modules.

This repository is an experimental, developer-focused prototype. Important pieces of the AI pipeline are intentionally stubbed for determinism and local testing.

## Architecture

The system has three main parts:

- Backend: Node.js + TypeScript + Express + Prisma (PostgreSQL).
- Frontend: Next.js (App Router) + React.
- Worker: scheduled/CLI ingestion worker that consumes a mocked jobs source and writes to the database.

The backend also includes a small in-process supervisor that orchestrates several agent modules (research, portfolio, fit-score, writer). Agents call deterministic tools and a stubbed `GroqClient` LLM gateway.

```mermaid
<flowchart TB
    User["Freelancer"]
    subgraph PP["PROPOSALPILOT"]
        Frontend["Web Application<br/>Next.js / React"]
        API["API Server<br/>Node.js + TypeScript"]
        Worker["Job Ingestion Worker<br/>Scheduled, no reasoning"]
        Supervisor["AI Supervisor<br/>(in-process function call)"]
        subgraph Agents["AI Agent Modules"]
            Research["Research Agent"]
            Portfolio["Portfolio Agent"]
            Fit["Fit-Score Agent<br/>(Zod-validated)"]
            Writer["Writer Agent"]
        end
        Database[("PostgreSQL")]
    end
    Jobs["Mock Jobs API"]
    Search["Web Search API"]
    LLMGateway["AI Provider Gateway"]
    Groq["Groq"]
    OpenRouter["OpenRouter"]
    User -->|"HTTPS"| Frontend
    Frontend -->|"REST API"| API
    API --> Database
    API --> Supervisor
    Worker --> Jobs
    Worker --> Database
    Supervisor --> Research
    Supervisor --> Portfolio
    Research --> Fit
    Portfolio --> Fit
    Fit --> Writer
    Agents --> LLMGateway
    Agents --> Search
    LLMGateway --> Groq
    LLMGateway --> OpenRouter
    Agents --> Database>
```

## Project structure

- backend/: server, agents, ingestion worker, Prisma schema
  - src/app.ts — Express app entry (no listen)
  - src/index.ts — server bootstrap (calls `app.listen`)
  - src/routes/ — Express routers (`jobs`, `analysis`)
  - src/controllers/ — HTTP controllers
  - src/services/ — Prisma-backed services (jobs)
  - src/agents/ — supervisor and agent modules (deterministic stubs)
  - src/llm/ — `GroqClient` stub, retry helper, logger, types
  - src/workers/ — ingestion worker and mock jobs API
  - prisma/schema.prisma — data model

- frontend/: Next.js app that calls the backend API
  - src/lib/api.ts — centralized fetch wrapper
  - src/app/jobs — jobs list and job detail pages
  - src/components/AnalyzeButton.tsx — client component to call analyze endpoint

## System Flow

1. Job ingestion (CLI/worker): `backend/src/workers/jobIngestionWorker.ts` reads mock jobs from `mockJobsApi`, validates with Zod, normalizes, and inserts into the `Job` table. A DB-level unique constraint on `(title, clientName)` prevents duplicates and the worker handles `P2002` duplicate errors.
2. API: `GET /jobs` and `GET /jobs/:id` serve persisted jobs via Prisma.
3. Analysis: `POST /jobs/:id/analyze` hooks into `backend/src/agents/supervisor.ts`. The supervisor runs `researchAgent` and `portfolioAgent` in parallel, then `fitScoreAgent`, then `writerAgent`. All agents are deterministic/stubbed and return structured placeholder data.
4. Frontend: pages under `frontend/src/app/` call the backend via `frontend/src/lib/api.ts`. The job detail page includes an `Analyze` button which posts to the analysis endpoint.

## Tech stack

- Node.js, TypeScript, Express
- Prisma ORM with PostgreSQL
- Next.js (App Router)
- Zod for input validation

## Agent architecture

- Agents are implemented as small modules under `backend/src/agents/`.
- `createAgent()` provides a minimal runner that: invokes synchronous tools, optionally calls the stubbed `GroqClient.generate`, and returns `{ agent: name, data: { tools, llm } }`.
- Agents in the repository:
  - `researchAgent` — uses a `web_search` deterministic tool and maps tool results to a `ResearchOutput`.
  - `portfolioAgent` — uses a `portfolio_search` deterministic tool to find candidate projects.
  - `fitScoreAgent` — computes a deterministic fit score (TODO: add Zod validation for output).
  - `writerAgent` — generates a short proposal text (currently a stubbed string).
- The supervisor (`runProposalPilot`) coordinates these agents and returns a `FinalResult` object.

## Data and job ingestion

- Mock jobs are defined in `backend/src/workers/mockJobsApi.ts` and used by the ingestion worker.
- The ingestion worker (`runJobIngestion`) validates records with Zod, normalizes fields, and inserts into the `Job` table using Prisma. Duplicate detection relies on the DB unique constraint `@@unique([title, clientName])` defined in `prisma/schema.prisma`.

## Model selection and stubbing

- `backend/src/llm/GroqClient.ts` is a stub that validates `GROQ_API_KEY` presence and returns deterministic responses. This avoids external LLM calls during local development.
- Agent outputs and tools are deterministic stubs to make testing and review predictable. See `backend/src/agents/*`.

## Setup

Prerequisites

- Node.js (compatible with the `package.json` versions)
- A running PostgreSQL instance and a `DATABASE_URL` connection string

Environment variables

- `DATABASE_URL` — Postgres connection string used by Prisma and the backend.
- `PORT` — backend port (default read from `backend/src/config/env.ts`).
- `GROQ_API_KEY` — required to construct the `GroqClient` (can be a dummy value for local testing, e.g. `stub`).
- `NEXT_PUBLIC_API_URL` — frontend runtime API base URL (defaults to `http://localhost:3000`).

Run backend (development)

```bash
cd backend
# set environment variables (example):
export DATABASE_URL='postgresql://postgres:postgres@localhost:5432/proposalpilot?schema=public'
export GROQ_API_KEY=stub
npm install
npm run dev
```

Run the ingestion worker (seeds mock jobs)

```bash
cd backend
export DATABASE_URL='postgresql://...'
npm run ingest:jobs
```

Print jobs (verify inserted rows)

```bash
cd backend
export DATABASE_URL='postgresql://...'
npm run print:jobs
```

Run supervisor (ad-hoc agent run)

```bash
cd backend
export GROQ_API_KEY=stub
npm run run:proposal
```

Run frontend (development)

```bash
cd frontend
export NEXT_PUBLIC_API_URL='http://localhost:3000'
npm install
npm run dev
```

## API overview

- `GET /health` — basic health check
- `GET /jobs` — list jobs (Prisma `findMany`)
- `GET /jobs/:id` — fetch job by UUID (validates UUID)
- `POST /jobs/:id/analyze` — run agent pipeline for seeded `mock-job-1` or run the existing stubbed analysis flow for persisted UUID jobs

Notes on the analyze endpoint

- The handler accepts the special seeded id `mock-job-1` which bypasses UUID validation and runs the in-process supervisor returning deterministic agent output.
- For persisted jobs, the endpoint uses a stubbed analysis service. The full agent-to-database analysis persistence is left as future work.

## Current scope and stubs

- Implemented and usable:
  - Jobs API (`GET /jobs`, `GET /jobs/:id`).
  - Job ingestion worker with mock source and dedupe handling.
  - Frontend pages that consume the Jobs API and call `POST /jobs/:id/analyze`.
  - Supervisor and agent modules that run in-process and return deterministic outputs.

- Intentionally stubbed or TODO:
  - `GroqClient` is a stub; replace with a real LLM SDK to enable real generation.
  - `fitScoreAgent` output validation (TODO: add Zod schema and strict validation).
  - Persistence of analysis results (Analysis/Research/Fit/Proposal models are present in Prisma schema but analysis write path is not implemented end-to-end).

## Development notes and where to modify behavior

- To change ingestion behavior: edit `backend/src/workers/jobIngestionWorker.ts` and `backend/src/workers/mockJobsApi.ts`.
- To modify agent behavior or tools: edit `backend/src/agents/*` and `backend/src/agents/createAgent.ts`.
- To replace LLM stubs with a real provider: update `backend/src/llm/GroqClient.ts` and any call sites that expect an LLM response.
- To persist analysis results: implement service/controller paths that write to `Analysis`, `Research`, `FitAssessment`, and `Proposal` tables defined in `prisma/schema.prisma`.

## Future work

- Replace deterministic stubs with real LLM calls and robust retry/backoff.
- Add Zod schemas and strict validation for agent outputs (especially fit-score and proposal content).
- Implement analysis persistence and user authentication/authorization.
- Add tests for agent orchestration and ingestion concurrency.

## Contact / contribution

For contributors: follow normal Git workflow. Open PRs against feature branches and include unit/integration tests where appropriate.
# ProposalPilot (phase3)

This directory contains scaffolding for ProposalPilot — a five-agent AI proposal-writing assistant.

Structure:

- `backend/` — Express + TypeScript + Prisma + PostgreSQL scaffold
- `frontend/` — Next.js + TypeScript scaffold
- `prompts.md` — prompt templates and agent prompts (to be filled)
