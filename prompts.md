# ProposalPilot — Prompts & AI Agent Reference

This document is the **source of truth for the prompts and agent prompts currently implemented** in the ProposalPilot codebase. It deliberately reflects only what exists in the code today, verified against `backend/src/` — not aspirational features.

Repository layout relevant to this document:

| File | Role |
|---|---|
| `backend/src/agents/supervisor.ts` | Deterministic pipeline orchestrator (no LLM prompt of its own) |
| `backend/src/agents/researchAgent.ts` | Research Agent — decision prompt + synthesis prompt |
| `backend/src/agents/portfolioAgent.ts` | Portfolio Agent — reasoning prompt |
| `backend/src/agents/fitScoreAgent.ts` | Fit Score Agent — scoring prompt |
| `backend/src/agents/writerAgent.ts` | Writer Agent — proposal prompt |
| `backend/src/memory/formatMemory.ts` | User-memory context block injected into the Writer prompt |
| `backend/src/llm/GroqClient.ts` | Groq provider implementation + default model |
| `backend/src/llm/GeminiClient.ts` | Gemini provider implementation + default model |
| `backend/src/llm/retry.ts` | Retry/backoff policy shared by providers |
| `backend/src/composition/proposalPilot.ts` | Composition root wiring providers + memory into the supervisor |

---

## 1. Shared prompt runtime

All agent prompts share the same runtime scaffolding on top of the concrete LLM provider.

### 1.1 JSON extraction

Agents ask the model to respond with a JSON object. Robustness is handled client-side, not by structured model output: each agent attempts to parse the raw text via `extractJsonFromLLMResponse`, which tries, in order:

1. A fenced code block (` ```json ... ``` `).
2. The first `{...}` / `[...]` substring found in the response.

If neither yields parseable JSON, the agent fails with an error (e.g. `Failed to parse LLM decision as JSON`). Every parsed object is then validated with a `.strict()` Zod schema; failures produce a descriptive error listing each invalid path.

### 1.2 Provider behavior (Groq / Gemini)

| Property | Value (both providers) |
|---|---|
| Temperature | `0.7` |
| Max output tokens | `1024` |
| Request timeout | `30 s` |
| Retries | `2` (3 total attempts) |
| Retryable conditions | HTTP `429` and `5xx`, plus network-level failures (`ECONNRESET`, `ETIMEDOUT`, resource-level errors) |
| Backoff | exponential (`1000ms → 2000ms`) |
| Logging | Request/response snippet + error logging via `llm/logger.ts`; records are never stored in the DB |

**Groq** (`GroqClient`): default model `llama-3.3-70b-versatile` (override with `GROQ_MODEL`). The primary provider — the backend refuses to start without `GROQ_API_KEY`.

**Gemini** (`GeminiClient`): default model `gemini-3.6-flash` (override with `GEMINI_MODEL`). A configured `GEMINI_MODEL=gemini-2.5-flash` is a **deprecated** value that is auto-mapped to `gemini-3.6-flash` with a warning. The backing SDK is `@google/genai`. Gemini is entirely optional (`GEMINI_API_KEY`).

Only the Writer stage uses the secondary provider; all other agents always run on Groq.

---

## 2. Agent prompts (current)

Contract notes shared across agents:

- Agents receive a typed `payload` and return an `AgentResult<Output>` where `output` is the Zod-validated data; validation failures **throw**, which the supervisor converts into stage failures.
- All prompts instruct the model to "Respond ONLY with the JSON object, no additional text."
- No agent prompt contains the user's raw password, `JWT_SECRET`, API keys, or stack traces.

### 2.1 Supervisor

**Purpose:** deterministic orchestrator; performs no LLM call itself. It validates the user and job, creates an `Analysis` in `RUNNING` state, runs the stages in order, persists every stage's output, and returns `{ analysisId, status: 'completed' | 'failed', errorMessage? }`.

**Execution order:**

1. **Stage 1 — concurrent:** `Promise.allSettled([research, portfolio])` so both agents start together.
   - If either rejects: analysis → `FAILED` with a message like `Research stage failed; Portfolio matching failed`. Success paths for each are then persisted — `Research` row, and `AnalysisPortfolioMatch` rows (re-validated against the user's real project IDs before insert).
2. **Stage 2 — Fit Score:** runs only after both Stage-1 results; failure → analysis `FAILED` with `Fit assessment failed`. Success is persisted as a `FitAssessment`.
3. **Stage 3 — Writer (conditional):** skipped entirely when `score < 70` (analysis still completes). Otherwise each provider runs via `createWriterAgent({ llm: providerLlm })` in parallel.
4. Analysis marked `COMPLETED`.

**Multi-provider writing:** `persistWriterResults` builds the writer provider list — Groq always, Gemini appended when present — then builds **one shared writer context** (`userId`, `job`, `research`, `portfolio`, `fitScore`, and the formatted `userMemory`) after Fit Score, and runs `Promise.allSettled` over the providers. Every provider outcome is persisted as its **own `Proposal` row** (`COMPLETED` with content, or `FAILED` with a sanitized `errorMessage`). The analysis is only failed when **every** provider fails (`Proposal generation failed`); a single failed provider does not invalidate a successful one.

**Error sanitization:** `safeErrorMessage` returns the original message only when it does not contain `ECONNREFUSED`, `GROQ`, or `key`; otherwise `Internal workflow error`.

### 2.2 Research Agent — decision prompt (`buildDecisionPrompt`)

**Agent:** `researchAgent` (**Step 1**, runs concurrently with Portfolio).

**Inputs:** `{ job: { id, title, description, clientName } }`.

**Behavior:** a bounded Observe → Reason → Decide → Act loop, default `maxIterations = 5`, `maxQueryLength = 300`. Each iteration the model decides between two Zod-validated actions:

- `{ "action": "SEARCH_WEB", "query": "...", "reason": "..." }`
- `{ "action": "FINISH", "reason": "..." }`

On `SEARCH_WEB` the agent calls the DuckDuckGo `webSearch` tool with the model-chosen query and appends the formatted results (or a recorded search-failure) to the observation list, then loops. On `FINISH` (or when iterations run out with at least one observation gathered) it moves to synthesis. Exhausting `maxIterations` with **zero** observations is an error.

**Prompt structure** (verbatim intent from `researchAgent.ts`):

> You are a research agent analyzing a job opportunity for a freelance proposal.
> JOB INFORMATION: `Title` · `Client` · `Description`
> GATHERED OBSERVATIONS: numbered `Observation N` blocks
> You are on iteration i of a maximum of M.
>
> Decide your next action. You have two options:
> 1. `SEARCH_WEB` — if you need more information. You must provide a search query.
> 2. `FINISH` — if you have enough information to produce a comprehensive research summary.
>
> Choose `FINISH` when: you have gathered sufficient information; you have enough context to write a meaningful summary; additional searches are unlikely to yield new useful information.
> Choose `SEARCH_WEB` when: you need more specific information about the client, industry, or requirements; the current observations are insufficient; you have a specific, focused query that would add new information.
>
> RULES:
> - The query must be specific and focused (not generic)
> - Do NOT repeat search queries you have already seen in observations
> - You MUST choose `FINISH` if you have reached the maximum iterations
> - Respond ONLY with the JSON object, no additional text

**Validation:** `ResearchActionSchema` — a Zod `discriminatedUnion` on `action` (`SEARCH_WEB` | `FINISH`), each branch `.strict()`, query bounded to 1–300 chars and trimmed.

**Tool:** `webSearch` (DuckDuckGo Instant Answer API, `backend/src/tools/webSearch.ts`), injectable for tests.

**Memory:** none.

**Downstream:** Fit Score and Writer consume the persisted `Research` (summary + sources).

### 2.3 Research Agent — synthesis prompt (`buildSynthesisPrompt`)

Runs after the loop ends. Inputs the final observation list and asks for a structured analysis:

> You are a research assistant analyzing a job opportunity for a freelance proposal.
> JOB INFORMATION: `Title` · `Client` · `Description`
> RESEARCH OBSERVATIONS: numbered blocks (or "No search results available.")
>
> Based on the job information and research observations above, provide a structured analysis.
> ```json
> {
>   "summary": "A comprehensive 2-4 paragraph analysis of the opportunity, including key requirements, market context, and relevant insights from the research.",
>   "sources": [ { "title": "...", "url": "https://example.com", "snippet": "Brief relevant excerpt..." } ]
> }
> ```
> RULES:
> - Base your analysis ONLY on the provided job information and observations
> - Do NOT invent sources or facts not present in the observations
> - Include the most relevant sources from the research observations
> - The summary should analyze the opportunity meaningfully for a freelance proposal
> - If observations are limited, acknowledge this in your analysis rather than fabricating information
> - Respond ONLY with the JSON object, no additional text

**Output:** `ResearchOutput = { summary, sources: [{ title, url, snippet? }] }` (`ResearchOutputSchema`, `.strict()`).

### 2.4 Portfolio Agent — reasoning prompt (`buildReasoningPrompt`)

**Agent:** `portfolioAgent` (**Step 1**, concurrent with Research).

**Inputs:** `{ job, portfolioProjects[], skills? }`.

**Behavior:** a **candidate search** (default implementation returns all of the user's projects with empty reasons; a custom `searchFn` can narrow candidates) is followed by a single LLM reasoning pass over the candidates.

**Prompt structure:**

> You are a portfolio analyst evaluating which projects from a freelancer's portfolio are most relevant to a specific job opportunity.
> JOB INFORMATION: `Title` · `Client` · `Description`
> CANDIDATE PORTFOLIO PROJECTS: `[i] ID / Title / Description / URL`
> FREELANCER SKILLS: comma-separated names (or "No specific skills provided.")
>
> Analyze each candidate project for relevance to the job. Consider:
> - Project relevance to the job requirements
> - Overlap with required skills and technologies
> - Domain similarity between the project and the job
> - Demonstrated capabilities that match what the job needs
> - Evidence from project descriptions and results
>
> ```json
> { "matches": [ { "portfolioProjectId": "exact-project-id", "relevanceReason": "Concise explanation..." } ] }
> ```
> RULES:
> - Use the exact project IDs provided above — do not invent or modify IDs
> - Only include projects that are genuinely relevant to the job
> - Do NOT fabricate project information beyond what is provided
> - It is acceptable to return zero matches if no project is relevant
> - Each match must have a meaningful, specific relevance reason
> - Do NOT include generic reasons like "Relevant to job"
> - Respond ONLY with the JSON object, no additional text

**Output:** `PortfolioOutput = { matches: [{ portfolioProjectId, relevanceReason }] }` (`PortfolioOutputSchema`, `.strict()`).

**Post-validation:** the supervisor confirms every returned `portfolioProjectId` exists in the user's projects before persisting `AnalysisPortfolioMatch` rows.

**Memory:** none.

### 2.5 Fit Score Agent — scoring prompt (`buildFitPrompt`)

**Agent:** `fitScoreAgent` (**Step 2**; runs only after Stage 1 succeeds for both agents).

**Inputs:** `{ job, skills?, research, portfolio }`.

**Behavior:** single-shot LLM assessment; result persisted as `FitAssessment` and used to gate the Writer.

**Prompt structure:**

> You are a career fit analyst evaluating how well a freelancer matches a specific job opportunity.
> JOB INFORMATION: `Title` · `Client` · `Description`
> FREELANCER SKILLS: comma-separated names (or "No specific skills provided.")
> RESEARCH FINDINGS: `summary` (or "No research summary available.")
> PORTFOLIO MATCHES: `[i] Project ID / Relevance` (or "No portfolio matches identified.")
>
> Evaluate:
> - Alignment between the freelancer's skills and the job requirements
> - Evidence from relevant portfolio projects
> - Strengths demonstrated by the freelancer's background and projects
> - Important gaps or missing evidence
> - Relevant findings from the research
> - Overall fit for the role
>
> ```json
> {
>   "score": <integer from 0 to 100>,
>   "recommendation": "<1-2 sentence recommendation about whether to apply and how>",
>   "strengths": [<non-empty array>],
>   "gaps": [<non-empty array>]
> }
> ```
> RULES:
> - score must be an integer between 0 and 100 (0 = no fit, 100 = perfect fit)
> - recommendation must be a meaningful, specific recommendation
> - strengths must be a non-empty array of specific strengths based on the provided context
> - gaps must be a non-empty array of specific gaps or areas for improvement
> - Do NOT invent skills, projects, or experience not present in the provided context
> - Base your assessment ONLY on the information provided above
> - Respond ONLY with the JSON object, no additional text

**Output:** `FitScoreOutput = { score: 0–100 int, recommendation, strengths[], gaps[] }` (`FitScoreOutputSchema`, `.strict()`).

**Gating rule (Supervisor):** Writer runs only when `score >= 70`.

### 2.6 Writer Agent — proposal prompt (`buildWriterPrompt`)

**Agent:** `writerAgent` (**Step 3**; conditional on fit score ≥ 70). Created fresh per run per provider via `createWriterAgent({ llm: providerLlm })`.

**Inputs:** `{ userId, job, research, portfolio, fitScore, userMemory? }`. The supervisor builds this context **once** and shares it with **every** provider so all proposals are generated from identical evidence.

**Memory resolution order:** 1) use the supervisor-provided `userMemory` (shared, pre-formatted); 2) otherwise the agent loads the user's memory from `MemoryStore` and formats it itself.

**Prompt structure:**

> You are an expert freelance proposal writer. Write a personalized proposal for the following job opportunity.
> JOB INFORMATION: `Title` · `Client` · `Description`
> RESEARCH FINDINGS: `summary`
> PORTFOLIO PROJECTS TO HIGHLIGHT: `[i] Relevance: ...`
> FIT ASSESSMENT: `Score: n/100` · `Recommendation` · strengths as bullets · gaps as bullets
> USER PROPOSAL PREFERENCES: formatted memory block (or "No saved user preferences.")
>
> Write a concise, professional proposal that:
> 1. Opens with a brief, engaging introduction referencing the specific job or client
> 2. Highlights the most relevant portfolio projects and why they matter for this job
> 3. Addresses strengths directly and frames gaps proactively
> 4. Uses the research findings to demonstrate understanding of the client's needs
> 5. Closes with a clear call to action
> 6. Keeps a professional but personable tone — avoid generic templated language
>
> RULES:
> - The proposal should be 3-5 paragraphs long
> - Tailor every section to this specific job — do NOT use generic filler
> - Reference specific portfolio projects or skills where relevant
> - Keep the tone confident but not arrogant
> - Honor the user proposal preferences above when they do not conflict with the job or verified portfolio information
> - Respond ONLY with the JSON object, no additional text
> ```json
> { "proposalText": "<the full proposal text>" }
> ```

**Output:** `WriterOutput = { proposalText }` (`WriterOutputSchema`, `.strict()`).

**Persistence:** each provider's outcome becomes a `Proposal` row carrying `provider`, `model`, `status` (`COMPLETED`/`FAILED`), `content`, and (on failure) a sanitized `errorMessage`.

### 2.7 User memory block (`formatMemoryForPrompt`)

`PostgresMemoryStore.getAllForUser(userId)` returns the user's `UserMemory` items (newest first). `formatMemoryForPrompt` renders them as:

```text
USER PROPOSAL PREFERENCES:
- {key}: {value}
- {key}: {value}

Apply the user preferences above when they do not conflict with the job requirements or verified portfolio information. Do not let a preference override factual evidence from the job or portfolio.
```

An empty memory store yields an empty string (the Writer falls back to "No saved user preferences."). Memory is the **only** store re-injected into an LLM stage across runs; the per-analysis tables (Research, FitAssessment, matches, proposals) are history shown in the UI and never fed back into prompts.

---

## 3. Prompt flow

```mermaid
flowchart LR
    U[User + Job] --> S[Supervisor<br/>deterministic]
    S --> R[Research Agent<br/>decision loop + web search]
    S --> P[Portfolio Agent<br/>candidate search + LLM reasoning]
    R --> F[Fit Score Agent<br/>score + strengths/gaps]
    P --> F
    F -->|score &gt;= 70| W1[Writer on Groq]
    F -->|score &gt;= 70| W2[Writer on Gemini<br/>optional]
    F -->|score &lt; 70| X["Writer skipped<br/>(analysis still COMPLETED)"]
    R --> DB[(PostgreSQL)]
    P --> DB
    F --> DB
    W1 --> DB
    W2 --> DB
```

Every node that talks to an LLM returns Zod-validated JSON; raw model text is never persisted.

---

## 4. Prompt evolution (implementation history)

Condensed history of how the current prompts were reached. Entries marked **superseded** describe behavior that is no longer true in code.

- **Initial scaffold (README.md + prompts.md created).** No AI calls yet; the "prompts" were planning documents for the web application, not executable agent instructions. **Superseded** as the authority — this document and the code are now the authority.
- **Mock analysis stage.** A placeholder `/jobs/:id/analyze` returned hard-coded analysis payloads so the UI could be built before any LLM integration. **Superseded** by the supervisor pipeline below.
- **First real agent prompts (fit-score + writer).** Single-shot prompts asking the model for JSON fit scores and proposal text; these are the ancestors of today's `fitScoreAgent` and `writerAgent` prompts.
- **Research agent with web search.** Added the bounded Observe → Decide → Act loop and the DuckDuckGo `webSearch` tool; the earlier static research prompt became the current `decision` + `synthesis` pair. Portfolio matching gained a candidate-search step.
- **Week 7 — advanced pipeline refactor.** Introduced the deterministic Supervisor; Research and Portfolio became concurrent; Fit Score became a mandatory gate; Writer became conditional (score ≥ 70). LLM integration moved from a stub/harness to the real `groq-sdk` (primary) and `@google/genai` (optional secondary) providers with retry/timeout behavior. A one-to-many `Proposal` model replaced the truncated single proposal, and per-provider persists allow one provider to fail without failing the analysis.
- **Week 7 — user memory.** Added `UserMemory` (PostgreSQL key/value), `MemoryStore` interface, `PostgresMemoryStore`, and the `USER PROPOSAL PREFERENCES` block now injected (once, shared) into the Writer prompt.

### Migration/reference notes for future prompt edits

- Editing a prompt means editing the TypeScript builder function, not a template file — there are no `.md` prompt templates loaded at runtime.
- Adding an agent requires: an agent module (typed `payload`/`output` + Zod schema), a step in `supervisor.ts` (including its error handling and persistence), and tests under `backend/tests/`.
- Any new prompt input should be Zod-validated at the same time as the output; consistency between providers is guaranteed by building the shared writer context once in `persistWriterResults`.
- Keep `maxIterations` bounded for the Research loop and always prefer JSON-with-extraction over unstructured output, matching every existing agent.