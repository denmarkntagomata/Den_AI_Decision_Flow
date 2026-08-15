import { NextResponse } from "next/server";
import { getRun } from "@/lib/runStore";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  const { runId } = await params;
  const run = getRun(runId);

  if (!run) {
    return NextResponse.json({ error: "not_found", message: `No run with id ${runId}` }, { status: 404 });
  }

  return NextResponse.json(run);
}
