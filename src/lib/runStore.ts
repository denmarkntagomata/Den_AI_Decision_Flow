import type { RunState, StepResult } from "./types";

// In-memory for this scale (single dev process) — same reasoning as
// BE-06's SQLite choice: durability/scale infra would be premature here.
// A real multi-instance deployment would move this to Redis or a DB row,
// exactly like BE-06's jobs table.
const runs = new Map<string, RunState>();

export function createRun(runId: string): RunState {
  const run: RunState = {
    runId,
    status: "running",
    currentNodeId: null,
    path: [],
    steps: [],
    startedAtIso: new Date().toISOString(),
    finishedAtIso: null,
    error: null,
  };
  runs.set(runId, run);
  return run;
}

export function getRun(runId: string): RunState | undefined {
  return runs.get(runId);
}

export function appendStep(runId: string, step: StepResult): void {
  const run = runs.get(runId);
  if (!run) return;
  run.steps.push(step);
  run.path.push(step.nodeId);
  run.currentNodeId = step.nodeId;
}

export function finishRun(runId: string, status: "succeeded" | "failed", error?: string): void {
  const run = runs.get(runId);
  if (!run) return;
  run.status = status;
  run.finishedAtIso = new Date().toISOString();
  if (error) run.error = error;
}
