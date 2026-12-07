import { NextRequest, NextResponse } from "next/server";
import { OWNER, updateTask } from "@/lib/task-events";

// Same as close, but the event says the owner turned the proposal down (retro counts these).
export async function POST(_req: NextRequest, { params }: { params: Promise<{ ref: string }> }) {
  const { ref: id } = await params;
  const task = await updateTask({ id }, { status: "closed" }, OWNER, "rejected");
  return task ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Task not found" }, { status: 404 });
}
