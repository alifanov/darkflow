import { NextRequest, NextResponse } from "next/server";
import { OWNER, updateTask } from "@/lib/task-events";

// Optional body {action: "reply" | "fix"}: approve and set what the worker does with an
// email-born task in one click (same as `df task set-action <n> <action>` + approve).
const ACTIONS = new Set(["reply", "fix"]);

export async function POST(req: NextRequest, { params }: { params: Promise<{ ref: string }> }) {
  const { ref: id } = await params;
  const body = await req.json().catch(() => ({}));
  const action = typeof body?.action === "string" && ACTIONS.has(body.action) ? body.action : undefined;
  // Approving overwrites needs-human — it is a status value now, so the two can no longer disagree.
  const task = await updateTask({ id }, { status: "approved", ...(action && { action }) }, OWNER);
  return task ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Task not found" }, { status: 404 });
}
