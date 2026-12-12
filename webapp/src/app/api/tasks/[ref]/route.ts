import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isPriority, isResolution, isTaskStatus, PRIORITY_LABEL_RU, RESOLUTION_LABEL_RU, TASK_STATUSES } from "@/lib/task-status";
import { parseTaskNumber, taskRef } from "@/lib/task-number";
import { GATES, isGate } from "@/lib/gates";
import { callerOf, updateTask } from "@/lib/task-events";
import type { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

async function findTask(repoUrl: string, number: number) {
  return prisma.task.findFirst({
    where: taskRef(repoUrl, number),
    include: { events: { orderBy: { at: "asc" }, select: { kind: true, from: true, to: true, actor: true, note: true, at: true } } },
  });
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ ref: string }> }) {
  const { ref: number } = await params;
  const repoUrl = req.nextUrl.searchParams.get("repoUrl");
  if (!repoUrl) {
    return NextResponse.json({ error: "repoUrl is required" }, { status: 400 });
  }
  const n = parseTaskNumber(number);
  if (n === null) {
    return NextResponse.json({ error: `invalid task number: ${number}` }, { status: 400 });
  }
  const task = await findTask(repoUrl, n);
  if (!task) {
    return NextResponse.json({ error: "task not found" }, { status: 404 });
  }
  return NextResponse.json(task);
}

interface PatchTaskBody {
  status?: string;
  priority?: string;
  // Compat: pre-4.38 callers sent this alongside status. true → "needs-human",
  // false → clear it (the caller's own status wins if it sent one).
  needsHuman?: boolean;
  action?: string | null;
  scheduledFor?: string | null;
  verifyFails?: number;
  gate?: string | null;
  ask?: string | null;
  prUrl?: string | null;
  // With status "closed": done (default) | rejected | duplicate.
  resolution?: string;
  // Why the status changed — stored on the `status` event.
  reason?: string;
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ ref: string }> }) {
  const { ref: number } = await params;
  const repoUrl = req.nextUrl.searchParams.get("repoUrl");
  if (!repoUrl) {
    return NextResponse.json({ error: "repoUrl is required" }, { status: 400 });
  }
  const n = parseTaskNumber(number);
  if (n === null) {
    return NextResponse.json({ error: `invalid task number: ${number}` }, { status: 400 });
  }
  let body: PatchTaskBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (body.status !== undefined && !isTaskStatus(body.status)) {
    return NextResponse.json({ error: `status must be one of: ${TASK_STATUSES.join(", ")}` }, { status: 400 });
  }
  if (body.gate != null && !isGate(body.gate)) {
    return NextResponse.json({ error: `gate must be one of: ${Object.keys(GATES).join(", ")}` }, { status: 400 });
  }
  if (body.priority !== undefined && !isPriority(body.priority)) {
    return NextResponse.json({ error: `priority must be one of: ${Object.keys(PRIORITY_LABEL_RU).join(", ")}` }, { status: 400 });
  }
  if (body.resolution !== undefined && (body.status !== "closed" || !isResolution(body.resolution))) {
    return NextResponse.json({ error: `resolution goes with status closed: ${Object.keys(RESOLUTION_LABEL_RU).join(", ")}` }, { status: 400 });
  }

  const project = await prisma.project.findUnique({ where: { repoUrl }, select: { id: true } });
  if (!project) {
    return NextResponse.json({ error: "project not found for repoUrl" }, { status: 404 });
  }
  const found = await prisma.task.findFirst({ where: taskRef(repoUrl, n), select: { id: true } });
  if (!found) {
    return NextResponse.json({ error: "task not found" }, { status: 404 });
  }

  const data: Prisma.TaskUpdateInput = {};
  if (body.status !== undefined) data.status = body.status;
  if (body.resolution !== undefined) data.resolution = body.resolution;
  if (body.priority !== undefined) data.priority = body.priority;
  if (body.needsHuman === true) data.status = "needs-human";
  if (body.action !== undefined) data.action = body.action;
  if (body.gate !== undefined) data.gate = body.gate;
  if (body.ask !== undefined) data.ask = body.ask?.trim() || null;
  if (body.prUrl !== undefined) data.prUrl = body.prUrl?.trim() || null;
  if (body.scheduledFor !== undefined) data.scheduledFor = body.scheduledFor ? new Date(body.scheduledFor) : null;
  if (body.verifyFails !== undefined) {
    if (!Number.isInteger(body.verifyFails) || body.verifyFails < 0) {
      return NextResponse.json({ error: "verifyFails must be a non-negative integer" }, { status: 400 });
    }
    data.verifyFails = body.verifyFails;
  }

  const task = await updateTask({ id: found.id }, data, callerOf(req), body.reason);
  return task ? NextResponse.json(task) : NextResponse.json({ error: "task not found" }, { status: 404 });
}
