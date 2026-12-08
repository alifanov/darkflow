import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isPriority, isTaskStatus, PRIORITY_LABEL_RU, TASK_STATUSES } from "@/lib/task-status";
import { GATES, isGate } from "@/lib/gates";
import { createWithNextNumber } from "@/lib/tasks";
import { callerOf } from "@/lib/task-events";
import { keyList } from "@/lib/observations";

export const dynamic = "force-dynamic";

const PRIORITY_RANK: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

interface CreateTaskBody {
  repoUrl: string;
  title: string;
  body?: string;
  priority?: string;
  source?: string;
  status?: string;
  // Compat: pre-4.38 callers sent this alongside status. It only ever meant
  // status "needs-human" — translated below, never stored.
  needsHuman?: boolean;
  action?: string;
  scheduledFor?: string;
  gate?: string;
  ask?: string;
  // Only set by the one-time GitHub Issues import script, to preserve history.
  comments?: { author?: string; body?: string; createdAt?: string }[];
  createdAt?: string;
  // Observation keys this task fixes ("k1,k2") and the hypothesis it is a step of ("H-012").
  obs?: string;
  hyp?: string;
}


export async function POST(req: NextRequest) {
  let body: CreateTaskBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!body.repoUrl || !body.title) {
    return NextResponse.json({ error: "repoUrl and title are required" }, { status: 400 });
  }
  if (body.status !== undefined && !isTaskStatus(body.status)) {
    return NextResponse.json({ error: `status must be one of: ${TASK_STATUSES.join(", ")}` }, { status: 400 });
  }
  if (body.gate !== undefined && !isGate(body.gate)) {
    return NextResponse.json({ error: `gate must be one of: ${Object.keys(GATES).join(", ")}` }, { status: 400 });
  }
  if (body.priority !== undefined && !isPriority(body.priority)) {
    return NextResponse.json({ error: `priority must be one of: ${Object.keys(PRIORITY_LABEL_RU).join(", ")}` }, { status: 400 });
  }

  const project = await prisma.project.findUnique({
    where: { repoUrl: body.repoUrl },
    select: { id: true, minPriority: true, autoApproveWeekly: true },
  });
  if (!project) {
    return NextResponse.json({ error: "project not found for repoUrl" }, { status: 404 });
  }
  const hyp = body.hyp?.trim()
    ? await prisma.hypothesis.findUnique({ where: { projectId_key: { projectId: project.id, key: body.hyp.trim() } }, select: { id: true } })
    : null;
  if (body.hyp?.trim() && !hyp) {
    return NextResponse.json({ error: `hypothesis ${body.hyp} not found — df hyp list` }, { status: 400 });
  }

  const priority = body.priority ?? "medium";
  const source = body.source ?? null;

  // Routine-filed tasks below the project's configured floor never enter the
  // queue — mirrors the old close_routine_below_priority worker behavior, just
  // skipping the insert instead of creating-then-closing.
  //
  // Exempt: "manual" (a human typed it) and "deckbook" (a task migrated from the
  // predecessor tracker). Neither is a routine proposing new work, and dropping
  // one silently would lose a decision the owner already made. The floor exists
  // to keep low-value *findings* out, not to filter an import.
  // Also exempt: "retro" — its tasks are proposed changes to the loop's own rules, not
  // product findings; a project floor at `high` would otherwise drop every one of them.
  if (source && source !== "manual" && source !== "deckbook" && source !== "retro") {
    const thresholdRank = PRIORITY_RANK[project.minPriority] ?? PRIORITY_RANK.medium;
    const rank = PRIORITY_RANK[priority] ?? PRIORITY_RANK.medium;
    if (rank > thresholdRank) {
      return NextResponse.json({ skipped: true, reason: `priority ${priority} below project minPriority ${project.minPriority}` });
    }
  }

  // Auto-approval policy (docs/auto-approve.md): a routine may create a task straight into
  // `approved` only within the project's weekly cap. Incidents (priority critical) are never
  // capped — something is broken right now. Over the cap the task is filed as `proposed` and the
  // caller is told why. A human typing a task ("manual") is not an auto-approval.
  let status = body.needsHuman ? "needs-human" : body.status ?? "proposed";
  let autoApproved = false;
  let downgraded: string | undefined;
  let heldReason: string | null = null;
  // A task born from an email carries untrusted text — it never skips the human, whoever files
  // it (prompt injection in a customer email must not reach fix-issues on its own).
  if (status === "approved" && (source === "mailbox" || source === "user-feedback")) {
    status = "proposed";
    heldReason = "untrusted-source";
    downgraded = `source ${source} is never auto-approved — filed as proposed`;
  }
  if (status === "approved" && source !== "manual") {
    if (priority !== "critical") {
      const used = await prisma.task.count({
        where: {
          projectId: project.id,
          autoApproved: true,
          priority: { not: "critical" },
          createdAt: { gte: new Date(Date.now() - 7 * 86_400_000) },
        },
      });
      if (used >= project.autoApproveWeekly) {
        status = "proposed";
        heldReason = "weekly-cap";
        downgraded = `weekly auto-approve limit reached (${used}/${project.autoApproveWeekly}) — filed as proposed`;
      }
    }
    autoApproved = status === "approved";
  }

  const task = await createWithNextNumber(project.id, {
    title: body.title,
    body: body.body ?? null,
    status,
    autoApproved,
    heldReason,
    priority,
    source,
    action: body.action ?? null,
    gate: body.gate ?? null,
    ask: body.ask?.trim() || null,
    scheduledFor: body.scheduledFor ? new Date(body.scheduledFor) : null,
    comments: body.comments?.length ? (body.comments as unknown as Prisma.InputJsonValue) : undefined,
    createdAt: body.createdAt ? new Date(body.createdAt) : new Date(),
    hypothesisId: hyp?.id ?? null,
    ...(status === "closed" && { closedAt: new Date(), resolution: "done" }),
  }, callerOf(req), heldReason);
  const obs = keyList(body.obs);
  if (obs.length) {
    await prisma.observation.updateMany({ where: { projectId: project.id, key: { in: obs } }, data: { taskId: task.id, status: "promoted" } });
  }

  return NextResponse.json({ number: task.number, id: task.id, status: task.status, ...(downgraded && { downgraded }) });
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const repoUrl = sp.get("repoUrl");
  if (!repoUrl) {
    return NextResponse.json({ error: "repoUrl is required" }, { status: 400 });
  }

  const project = await prisma.project.findUnique({ where: { repoUrl }, select: { id: true } });
  if (!project) {
    return NextResponse.json([]);
  }

  // `state` is a compat alias for callers still passing --state open|closed|all
  // (df CLI, worker, routine templates) — "closed" is just a status value now.
  const state = sp.get("state") ?? "open";
  const where: Prisma.TaskWhereInput = { projectId: project.id };
  if (state === "open") where.status = { not: "closed" };
  else if (state === "closed") where.status = "closed";
  const status = sp.get("status");
  if (status) where.status = status;
  const source = sp.get("source");
  if (source) where.source = source;
  const action = sp.get("action");
  if (action) where.action = action;
  // Compat with pre-4.38 callers: ?needsHuman=true is the "needs-human" status.
  if (sp.get("needsHuman") === "true") where.status = "needs-human";

  const tasks = await prisma.task.findMany({
    where,
    orderBy: { number: "asc" },
    select: {
      number: true,
      title: true,
      body: true,
      status: true,
      priority: true,
      source: true,
      action: true,
      scheduledFor: true,
      comments: true,
      prUrl: true,
      createdAt: true,
      closedAt: true,
      updatedAt: true,
      autoApproved: true,
      disputed: true,
    },
  });

  return NextResponse.json(tasks);
}
