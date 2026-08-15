import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { inngest } from "@/inngest/client";
import { createRun } from "@/lib/runStore";

const nodeSchema = z.object({
  id: z.string(),
  type: z.literal("decisionNode"),
  position: z.object({ x: z.number(), y: z.number() }),
  data: z.object({ label: z.string(), prompt: z.string() }),
});

const edgeSchema = z.object({
  id: z.string(),
  source: z.string(),
  target: z.string(),
  sourceHandle: z.enum(["yes", "no"]),
});

const bodySchema = z.object({
  nodes: z.array(nodeSchema).min(1),
  edges: z.array(edgeSchema),
  startNodeId: z.string(),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body", message: "Request body must be valid JSON" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      { error: first.path.join("."), message: first.message },
      { status: 400 }
    );
  }

  const { nodes, edges, startNodeId } = parsed.data;

  if (!nodes.some((n) => n.id === startNodeId)) {
    return NextResponse.json(
      { error: "startNodeId", message: "startNodeId does not match any node in the graph" },
      { status: 400 }
    );
  }

  const runId = randomUUID();
  createRun(runId);

  // Fire-and-return: this is the whole point. The API answers instantly;
  // Inngest's dev server picks up the event and runs the function in the
  // background, exactly like BE-06's worker thread.
  await inngest.send({
    name: "workflow/execute",
    data: { runId, nodes, edges, startNodeId },
  });

  return NextResponse.json({ runId, statusUrl: `/api/runs/${runId}` }, { status: 202 });
}
