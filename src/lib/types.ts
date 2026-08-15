export type DecisionNodeData = {
  label: string;
  prompt: string; // empty prompt = terminal outcome node, no LLM call
};

export type FlowNode = {
  id: string;
  type: "decisionNode";
  position: { x: number; y: number };
  data: DecisionNodeData;
};

export type FlowEdgeKind = "yes" | "no";

export type FlowEdge = {
  id: string;
  source: string;
  target: string;
  sourceHandle: FlowEdgeKind;
};

export type WorkflowGraph = {
  nodes: FlowNode[];
  edges: FlowEdge[];
};

export type StepResult = {
  nodeId: string;
  label: string;
  prompt: string;
  answer: "YES" | "NO" | null; // null for terminal outcome nodes
  attempt: number;
  timestampIso: string;
  error?: string;
};

export type RunStatus = "running" | "succeeded" | "failed";

export type RunState = {
  runId: string;
  status: RunStatus;
  currentNodeId: string | null;
  path: string[]; // ordered list of node ids visited
  steps: StepResult[];
  startedAtIso: string;
  finishedAtIso: string | null;
  error: string | null;
};
