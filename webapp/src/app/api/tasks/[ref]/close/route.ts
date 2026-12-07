import { NextRequest, NextResponse } from "next/server";
import { OWNER, updateTask } from "@/lib/task-events";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ ref: string }> }) {
  const { ref: id } = await params;
  const task = await updateTask({ id }, { status: "closed" }, OWNER);
  return task ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Task not found" }, { status: 404 });
}
