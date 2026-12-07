import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseTaskNumber } from "@/lib/task-number";
import { callerOf, eventOp, isPostedKind, POSTED_KINDS } from "@/lib/task-events";

// `df task event <n> <kind> [--note N]` — the worker records what happened to a task
// (review verdict, merge, live check, revert) as a row, not only as comment text.
export async function POST(req: NextRequest, { params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const repoUrl = req.nextUrl.searchParams.get("repoUrl");
  const n = parseTaskNumber(ref);
  if (!repoUrl || n === null) return NextResponse.json({ error: "repoUrl and a task number are required" }, { status: 400 });
  const body = await req.json().catch(() => null);
  if (!isPostedKind(body?.kind)) return NextResponse.json({ error: `kind must be one of: ${POSTED_KINDS.join(", ")}` }, { status: 400 });

  const task = await prisma.task.findFirst({ where: { number: n, project: { repoUrl } }, select: { id: true } });
  if (!task) return NextResponse.json({ error: "task not found" }, { status: 404 });
  await eventOp(task.id, body.kind, callerOf(req), { note: typeof body.note === "string" ? body.note : null });
  return NextResponse.json({ ok: true });
}
