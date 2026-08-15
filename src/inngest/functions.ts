import { inngest } from "./client";
import { askYesNo, LLMAnswerInvalid } from "@/lib/llm";
import { appendStep, finishRun } from "@/lib/runStore";
import type { FlowEdge, FlowNode, StepResult } from "@/lib/types";

type ExecuteEventData = {
  runId: string;
  nodes: FlowNode[];
  edges: FlowEdge[];
  startNodeId: string;
};

const MAX_NODE_ATTEMPTS = 3; // per-node retry ceiling, same pattern as BE-06's job retries

export const executeDecisionFlow = inngest.createFunction(
  {
    id: "execute-decision-flow",
    retries: 0, // we handle retry per-node ourselves, deliberately, so partial progress survives a single node's failure
    triggers: [{ event: "workflow/execute" }],
  },
  async ({ event, step }) => {
    const { runId, nodes, edges, startNodeId } = event.data as ExecuteEventData;

    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    let currentId: string | null = startNodeId;
    let guard = 0; // safety valve against an accidentally cyclic graph

    while (currentId && guard < 100) {
      guard++;
      const node: FlowNode | undefined = nodeById.get(currentId);
      if (!node) {
        await step.run(`missing-node-${currentId}`, async () => {
          finishRun(runId, "failed", `Edge pointed at missing node ${currentId}`);
        });
        return { runId, status: "failed" };
      }

      // Terminal outcome node: no prompt means "stop here", no LLM call needed.
      if (!node.data.prompt || node.data.prompt.trim() === "") {
        await step.run(`terminal-${node.id}`, async () => {
          const result: StepResult = {
            nodeId: node.id,
            label: node.data.label,
            prompt: "",
            answer: null,
            attempt: 1,
            timestampIso: new Date().toISOString(),
          };
          appendStep(runId, result);
        });
        break;
      }

      // Decision node: real LLM call, wrapped as its own retried Inngest step.
      const answer: "YES" | "NO" | "ERROR" = await step.run(`decide-${node.id}`, async () => {
        let lastError = "";
        for (let attempt = 1; attempt <= MAX_NODE_ATTEMPTS; attempt++) {
          try {
            const result = await askYesNo(node.data.prompt);
            appendStep(runId, {
              nodeId: node.id,
              label: node.data.label,
              prompt: node.data.prompt,
              answer: result,
              attempt,
              timestampIso: new Date().toISOString(),
            });
            return result;
          } catch (err) {
            lastError = err instanceof LLMAnswerInvalid ? err.message : String(err);
          }
        }
        appendStep(runId, {
          nodeId: node.id,
          label: node.data.label,
          prompt: node.data.prompt,
          answer: null,
          attempt: MAX_NODE_ATTEMPTS,
          timestampIso: new Date().toISOString(),
          error: lastError,
        });
        return "ERROR";
      });

      if (answer === "ERROR") {
        await step.run(`fail-run-${runId}`, async () => {
          finishRun(runId, "failed", `Node "${node.data.label}" failed after ${MAX_NODE_ATTEMPTS} attempts`);
        });
        return { runId, status: "failed" };
      }

      const kind = answer === "YES" ? "yes" : "no";
      const nextEdge = edges.find((e) => e.source === node.id && e.sourceHandle === kind);
      currentId = nextEdge ? nextEdge.target : null;
    }

    await step.run(`finish-${runId}`, async () => {
      finishRun(runId, "succeeded");
    });
    return { runId, status: "succeeded" };
  }
);
