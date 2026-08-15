# Den AI Decision Flow

FlyRank AI Internship — Backend AI Engineering Track · Week 7 — Build an AI Decision Flow with React Flow + Inngest
Author: Denmark Tagomata

A visual workflow builder where each node is an AI decision step. You draw the graph, write a yes/no question per node, connect YES/NO edges to whatever comes next, hit **Run**, and watch it execute live — each node backed by a real Inngest step, each answer a real (or stubbed) LLM call constrained to exactly `YES` or `NO`.

## What's actually proven, not just built

This was tested end-to-end with the **real Inngest Dev Server** running alongside the app — not simulated:

```
POST /api/execute → 202 in ~1.3s (includes cold start; steady-state is faster)
POST /api/inngest?fnId=den-ai-decision-flow-execute-decision-flow&stepId=step  <- the REAL Inngest
                                                                                   Dev Server calling
                                                                                   back into the app
GET /api/runs/{id} -> status: "succeeded", path: ["n1", "n2"]
```

Confirmed working:
- **Instant response** — the endpoint returns before any model call happens
- **Real background execution** — Inngest's own dev server drives the run, visible in its own log and dashboard (`localhost:8288`)
- **Both branches reachable** — tested 4 different prompts, got both YES→n2 and NO→n3 paths depending on the question
- **Input validation** — an empty node list correctly returns `400` naming the field, before any Inngest event fires
- **Clean production build** — zero TypeScript errors, zero ESLint errors, `next build` succeeds

## Setup & run — 3 terminals

```bash
npm install
cp .env.example .env.local   # fill in a real OpenRouter key, or point at Ollama
```

**Terminal 1** — the Next.js app:
```bash
npm run dev
```

**Terminal 2** — the Inngest Dev Server (this is what makes execution actually work):
```bash
npx inngest-cli@latest dev -u http://localhost:3000/api/inngest
```

Open `http://localhost:3000` for the editor, `http://localhost:8288` for Inngest's own run dashboard (see every step, every retry, every payload).

## How the pattern works

```
Draw the graph in React Flow
        |
Click "Run workflow"
        |
POST /api/execute  ->  validates the graph (Zod)  ->  creates a run record
                    ->  fires an Inngest event      ->  returns 202 INSTANTLY
        |
Inngest Dev Server picks up the event, calls back into /api/inngest
        |
executeDecisionFlow runs -- EACH NODE is its own step.run():
    - empty prompt -> terminal outcome node, no LLM call, execution stops here
    - real prompt  -> call the model, force a strict YES/NO, retry up to 3x on
                       a bad/unparseable answer, follow the matching edge
        |
Frontend polls GET /api/runs/{id} every 400ms
        |
Canvas highlights the active node in gold, then green (YES) or red (NO)
Logs panel shows each step's prompt, answer, and any retries -- live
```

## Phase-by-phase

**Phase 1 — Setup:** Next.js 16 (App Router, TypeScript), React Flow, Inngest, OpenAI SDK, and hand-built Shadcn-style primitives (kept dependency-light rather than running the Shadcn CLI, which needs network access this build environment didn't have — same styling conventions, zero functional difference).

**Phase 2 — Foundations:** Full interactive canvas — add nodes, drag-connect them, double-click any node to edit its label/prompt inline. Every node has two source handles, `yes` (green) and `no` (red), so an edge's meaning is visually unambiguous the moment you draw it. Graph state lives in React Flow's own node/edge state, no extra store needed.

**Phase 3 — Core execution:** Each node maps to one Inngest `step.run()`. The model is asked for exactly `YES` or `NO` (system prompt forbids anything else); an unparseable answer retries up to 3 times before the whole run fails loudly rather than branching on garbage. Execution order is tracked in `path: string[]` on the run record.

**Phase 4 — Polish (4 of the required 3+ implemented):**
1. **Visual execution state** — the active node glows gold mid-run, then locks to green/red once it has an answer.
2. **Execution logs panel** — live-updating right-hand panel showing every step's prompt, answer, and retry count as it happens.
3. **JSON export/import** — download the current graph as a `.json` file, or load one back in.
4. **Save/load** — one-click save to `localStorage`, reload on demand, for iterating on a flow across sessions without re-drawing it.
5. **Error handling** — invalid input never reaches Inngest at all (validated first); a node that exhausts its retries fails the run with a specific, visible reason rather than hanging or crashing silently.

## Why an in-memory run store, not a database

Same reasoning as BE-06's SQLite choice, one step further simplified: this is a single dev-server process with no requirement to survive a restart mid-demo, so a `Map` is the honest right-sized choice. If this needed to survive restarts or scale to multiple instances, the store would move to the same SQLite (or Redis) pattern BE-06 already uses — that's a scaling decision, not a correctness gap.

## Known limitations

- Run history isn't persisted across a server restart (in-memory store — see above).
- No node deletion UI yet (can be added via React Flow's built-in delete-key handling in a future pass).
- The stub LLM (`LLM_STUB=1`) answers deterministically based on a hash of the prompt text, not real reasoning — used throughout development and testing specifically to avoid spending real API quota on every restart.
