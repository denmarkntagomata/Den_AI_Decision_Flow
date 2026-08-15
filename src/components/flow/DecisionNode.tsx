"use client";

import { useState, useCallback } from "react";
import { Handle, Position, useReactFlow, type NodeProps } from "reactflow";

export type DecisionNodeVisualData = {
  label: string;
  prompt: string;
  executionState?: "idle" | "active" | "done-yes" | "done-no" | "error";
};

export function DecisionNode({ id, data, selected }: NodeProps<DecisionNodeVisualData>) {
  const { setNodes } = useReactFlow();
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(data.label);
  const [prompt, setPrompt] = useState(data.prompt);

  const isTerminal = !data.prompt || data.prompt.trim() === "";

  const commit = useCallback(() => {
    setNodes((nds) =>
      nds.map((n) => (n.id === id ? { ...n, data: { ...n.data, label, prompt } } : n))
    );
    setEditing(false);
  }, [id, label, prompt, setNodes]);

  const stateRing =
    data.executionState === "active"
      ? "ring-2 ring-[var(--gold)] shadow-[0_0_18px_rgba(255,201,8,0.5)]"
      : data.executionState === "done-yes"
      ? "ring-2 ring-[var(--yes)]"
      : data.executionState === "done-no"
      ? "ring-2 ring-[var(--no)]"
      : data.executionState === "error"
      ? "ring-2 ring-red-600"
      : selected
      ? "ring-2 ring-[var(--gold)]/60"
      : "ring-1 ring-[var(--panel-border)]";

  return (
    <div
      className={`min-w-[220px] max-w-[260px] rounded-lg bg-[var(--panel)] ${stateRing} text-[var(--paper)] shadow-lg transition-shadow`}
      onDoubleClick={() => setEditing(true)}
    >
      <Handle type="target" position={Position.Top} className="!bg-[var(--gold)] !w-2.5 !h-2.5" />

      <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--panel-border)]">
        {editing ? (
          <input
            autoFocus
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="bg-transparent text-sm font-semibold outline-none border-b border-[var(--gold)] w-full text-[var(--paper)]"
          />
        ) : (
          <span className="text-sm font-semibold truncate">{data.label || "Untitled"}</span>
        )}
        {isTerminal && !editing && (
          <span className="text-[10px] uppercase tracking-wide text-[var(--paper)]/50 ml-2 shrink-0">outcome</span>
        )}
      </div>

      <div className="px-3 py-2">
        {editing ? (
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onBlur={commit}
            placeholder="Decision prompt — leave empty for a terminal outcome node"
            className="w-full text-xs bg-black/30 rounded p-2 outline-none resize-none text-[var(--paper)] placeholder:text-[var(--paper)]/40"
            rows={3}
          />
        ) : (
          <p className="text-xs text-[var(--paper)]/70 line-clamp-3 min-h-[1.5rem]">
            {data.prompt || "No prompt — this node just marks an outcome."}
          </p>
        )}
      </div>

      {editing && (
        <div className="px-3 pb-2 flex justify-end">
          <button
            onClick={commit}
            className="text-[10px] px-2 py-1 rounded bg-[var(--gold)] text-[var(--ink)] font-semibold"
          >
            Done
          </button>
        </div>
      )}

      {!isTerminal && (
        <div className="flex text-[10px] font-semibold border-t border-[var(--panel-border)]">
          <div className="flex-1 text-center py-1.5 text-[var(--yes)] relative">
            YES
            <Handle
              type="source"
              position={Position.Bottom}
              id="yes"
              style={{ left: "25%" }}
              className="!bg-[var(--yes)] !w-2.5 !h-2.5"
            />
          </div>
          <div className="w-px bg-[var(--panel-border)]" />
          <div className="flex-1 text-center py-1.5 text-[var(--no)] relative">
            NO
            <Handle
              type="source"
              position={Position.Bottom}
              id="no"
              style={{ left: "75%" }}
              className="!bg-[var(--no)] !w-2.5 !h-2.5"
            />
          </div>
        </div>
      )}
    </div>
  );
}
