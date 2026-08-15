"use client";

import { useCallback, useRef, useState } from "react";
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  addEdge,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
  type NodeTypes,
  MarkerType,
} from "reactflow";
import "reactflow/dist/style.css";
import { DecisionNode, type DecisionNodeVisualData } from "./DecisionNode";
import type { RunState } from "@/lib/types";

const nodeTypes: NodeTypes = { decisionNode: DecisionNode };

let idCounter = 1;
const nextId = () => `node-${idCounter++}`;

const initialNodes: Node<DecisionNodeVisualData>[] = [
  {
    id: "node-1",
    type: "decisionNode",
    position: { x: 60, y: 60 },
    data: { label: "Start", prompt: "Is this message a support request?" },
  },
  {
    id: "node-2",
    type: "decisionNode",
    position: { x: -140, y: 260 },
    data: { label: "Support", prompt: "" },
  },
  {
    id: "node-3",
    type: "decisionNode",
    position: { x: 260, y: 260 },
    data: { label: "Sales", prompt: "" },
  },
];

const initialEdges: Edge[] = [
  { id: "e1-2", source: "node-1", sourceHandle: "yes", target: "node-2", label: "YES" },
  { id: "e1-3", source: "node-1", sourceHandle: "no", target: "node-3", label: "NO" },
];

function edgeStyleFor(sourceHandle: string | null | undefined) {
  const yes = sourceHandle === "yes";
  return {
    stroke: yes ? "var(--yes)" : "var(--no)",
    strokeWidth: 2,
  };
}

export function FlowEditor() {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(
    initialEdges.map((e) => ({
      ...e,
      style: edgeStyleFor(e.sourceHandle),
      markerEnd: { type: MarkerType.ArrowClosed, color: e.sourceHandle === "yes" ? "#22c55e" : "#ef4444" },
    }))
  );
  const [startNodeId, setStartNodeId] = useState("node-1");
  const [run, setRun] = useState<RunState | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const onConnect = useCallback(
    (connection: Connection) => {
      const yes = connection.sourceHandle === "yes";
      setEdges((eds) =>
        addEdge(
          {
            ...connection,
            style: edgeStyleFor(connection.sourceHandle),
            label: yes ? "YES" : "NO",
            markerEnd: { type: MarkerType.ArrowClosed, color: yes ? "#22c55e" : "#ef4444" },
          },
          eds
        )
      );
    },
    [setEdges]
  );

  const addNode = useCallback(() => {
    const id = nextId();
    setNodes((nds) => [
      ...nds,
      {
        id,
        type: "decisionNode",
        position: { x: 80 + ((nds.length * 40) % 300), y: 80 + ((nds.length * 60) % 400) },
        data: { label: "New node", prompt: "" },
      },
    ]);
  }, [setNodes]);

  const applyExecutionState = useCallback(
    (state: RunState | null) => {
      setNodes((nds) =>
        nds.map((n) => {
          if (!state) return { ...n, data: { ...n.data, executionState: "idle" } };
          const step = state.steps.find((s) => s.nodeId === n.id);
          const isCurrent = state.status === "running" && state.currentNodeId === n.id;
          let executionState: DecisionNodeVisualData["executionState"] = "idle";
          if (isCurrent) executionState = "active";
          else if (step?.error) executionState = "error";
          else if (step?.answer === "YES") executionState = "done-yes";
          else if (step?.answer === "NO") executionState = "done-no";
          else if (step && step.answer === null && !step.error) executionState = "done-yes"; // terminal reached
          return { ...n, data: { ...n.data, executionState } };
        })
      );
    },
    [setNodes]
  );

  const runWorkflow = useCallback(async () => {
    setError(null);
    setRun(null);
    setRunning(true);

    const payload = {
      nodes: nodes.map((n) => ({
        id: n.id,
        type: "decisionNode" as const,
        position: n.position,
        data: { label: n.data.label, prompt: n.data.prompt },
      })),
      edges: edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: (e.sourceHandle as "yes" | "no") || "yes",
      })),
      startNodeId,
    };

    const res = await fetch("/api/execute", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const body = await res.json();
      setError(`${body.error}: ${body.message}`);
      setRunning(false);
      return;
    }

    const { runId } = await res.json();

    pollRef.current = setInterval(async () => {
      const r = await fetch(`/api/runs/${runId}`);
      if (!r.ok) return;
      const state: RunState = await r.json();
      setRun(state);
      applyExecutionState(state);

      if (state.status !== "running") {
        if (pollRef.current) clearInterval(pollRef.current);
        setRunning(false);
      }
    }, 400);
  }, [nodes, edges, startNodeId, applyExecutionState]);

  const exportJson = useCallback(() => {
    const payload = { nodes, edges, startNodeId };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "decision-flow.json";
    a.click();
    URL.revokeObjectURL(url);
  }, [nodes, edges, startNodeId]);

  const importInputRef = useRef<HTMLInputElement>(null);
  const importJson = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result as string);
          setNodes(parsed.nodes || []);
          setEdges(parsed.edges || []);
          if (parsed.startNodeId) setStartNodeId(parsed.startNodeId);
          setError(null);
        } catch {
          setError("import: file is not valid workflow JSON");
        }
      };
      reader.readAsText(file);
    },
    [setNodes, setEdges]
  );

  const saveLocal = useCallback(() => {
    localStorage.setItem("den-decision-flow", JSON.stringify({ nodes, edges, startNodeId }));
  }, [nodes, edges, startNodeId]);

  const loadLocal = useCallback(() => {
    const raw = localStorage.getItem("den-decision-flow");
    if (!raw) {
      setError("load: no saved workflow found in this browser");
      return;
    }
    const parsed = JSON.parse(raw);
    setNodes(parsed.nodes || []);
    setEdges(parsed.edges || []);
    if (parsed.startNodeId) setStartNodeId(parsed.startNodeId);
  }, [setNodes, setEdges]);

  return (
    <div className="w-full h-screen flex flex-col bg-[var(--ink)]">
      <header className="flex items-center gap-2 px-4 py-3 border-b border-[var(--panel-border)] bg-[var(--panel)] flex-wrap">
        <h1 className="text-[var(--gold)] font-bold text-sm mr-4">AI Decision Flow</h1>

        <button onClick={addNode} className="text-xs px-3 py-1.5 rounded bg-black/30 hover:bg-black/50 text-[var(--paper)]">
          + Add node
        </button>

        <label className="text-xs text-[var(--paper)]/70 ml-2">
          Start:
          <select
            value={startNodeId}
            onChange={(e) => setStartNodeId(e.target.value)}
            className="ml-1 bg-black/30 rounded px-2 py-1 text-[var(--paper)]"
          >
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.data.label || n.id}
              </option>
            ))}
          </select>
        </label>

        <div className="flex-1" />

        <button onClick={saveLocal} className="text-xs px-3 py-1.5 rounded bg-black/30 hover:bg-black/50 text-[var(--paper)]">
          Save
        </button>
        <button onClick={loadLocal} className="text-xs px-3 py-1.5 rounded bg-black/30 hover:bg-black/50 text-[var(--paper)]">
          Load
        </button>
        <button onClick={exportJson} className="text-xs px-3 py-1.5 rounded bg-black/30 hover:bg-black/50 text-[var(--paper)]">
          Export JSON
        </button>
        <button
          onClick={() => importInputRef.current?.click()}
          className="text-xs px-3 py-1.5 rounded bg-black/30 hover:bg-black/50 text-[var(--paper)]"
        >
          Import JSON
        </button>
        <input
          ref={importInputRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])}
        />

        <button
          onClick={runWorkflow}
          disabled={running}
          className="text-xs px-4 py-1.5 rounded bg-[var(--gold)] text-[var(--ink)] font-bold disabled:opacity-50"
        >
          {running ? "Running…" : "▶ Run workflow"}
        </button>
      </header>

      {error && (
        <div className="px-4 py-2 bg-red-950 text-red-300 text-xs border-b border-red-800">⚠ {error}</div>
      )}

      <div className="flex-1 flex min-h-0">
        <div className="flex-1 relative">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            nodeTypes={nodeTypes}
            fitView
            proOptions={{ hideAttribution: true }}
          >
            <Background color="#3a2a17" gap={20} />
            <Controls />
            <MiniMap pannable zoomable />
          </ReactFlow>
        </div>

        <aside className="w-80 border-l border-[var(--panel-border)] bg-[var(--panel)] flex flex-col">
          <div className="px-3 py-2 border-b border-[var(--panel-border)] text-xs font-semibold text-[var(--gold)]">
            Execution log {run && <span className="text-[var(--paper)]/50 font-normal">· {run.status}</span>}
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {!run && <p className="text-xs text-[var(--paper)]/40">Run the workflow to see step-by-step results here.</p>}
            {run?.steps.map((s, i) => (
              <div key={i} className="text-xs bg-black/30 rounded p-2">
                <div className="flex justify-between items-center">
                  <span className="font-semibold">{s.label}</span>
                  {s.answer && (
                    <span className={s.answer === "YES" ? "text-[var(--yes)]" : "text-[var(--no)]"}>{s.answer}</span>
                  )}
                  {s.error && <span className="text-red-400">ERROR</span>}
                </div>
                {s.prompt && <p className="text-[var(--paper)]/50 mt-1 line-clamp-2">{s.prompt}</p>}
                {s.error && <p className="text-red-400 mt-1">{s.error}</p>}
                {s.attempt > 1 && <p className="text-[var(--gold)]/70 mt-1">retried — attempt {s.attempt}</p>}
              </div>
            ))}
            {run?.status === "failed" && (
              <div className="text-xs bg-red-950 text-red-300 rounded p-2">Run failed: {run.error}</div>
            )}
            {run?.status === "succeeded" && (
              <div className="text-xs bg-green-950 text-green-300 rounded p-2">
                Run completed — {run.path.length} node{run.path.length !== 1 ? "s" : ""} visited
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
