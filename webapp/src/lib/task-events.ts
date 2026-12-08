import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

// Event kinds a caller may post to POST /api/tasks/[ref]/event. `created`, `status` and
// `disputed` are written by the server itself.
export const POSTED_KINDS = ["verify-pass", "verify-fail", "forbidden", "merged", "deploy-pass", "deploy-fail", "reverted"] as const;
export const isPostedKind = (k: unknown): k is (typeof POSTED_KINDS)[number] =>
  typeof k === "string" && (POSTED_KINDS as readonly string[]).includes(k);

// Who is calling. `df` sends X-Darkflow-Actor (worker | routine:<name>) and X-Darkflow-Run.
// Without it: a browser (it always sends Sec-Fetch-Mode, curl never does) is the owner in the
// Web UI; anything else — a pre-4.67 `df`, a script — is "agent".
export function callerOf(req: Request) {
  const clip = (v: string | null) => v?.trim().slice(0, 80) || null;
  const actor = clip(req.headers.get("x-darkflow-actor")) ?? (req.headers.get("sec-fetch-mode") ? "owner" : "agent");
  return { actor, runId: clip(req.headers.get("x-darkflow-run")) };
}
export type Caller = ReturnType<typeof callerOf>;
export const OWNER: Caller = { actor: "owner", runId: null };

export const eventOp = (
  taskId: string,
  kind: string,
  by: Caller,
  x: { from?: string | null; to?: string | null; note?: string | null } = {},
) =>
  prisma.taskEvent.create({
    data: { taskId, kind, actor: by.actor, runId: by.runId, from: x.from ?? null, to: x.to ?? null, note: x.note?.slice(0, 2000) ?? null },
  });

// The one way to change a task: a status change also writes a `status` event (same transaction)
// and stamps closedAt + resolution (default "done"); reopening clears both. Returns null when the
// task does not exist.
export async function updateTask(where: Prisma.TaskWhereUniqueInput, data: Prisma.TaskUpdateInput, by: Caller, note?: string | null) {
  const before = await prisma.task.findUnique({ where, select: { id: true, status: true } });
  if (!before) return null;
  const to = typeof data.status === "string" ? data.status : undefined;
  if (to === "closed") {
    data.closedAt = new Date();
    data.resolution ??= "done";
  } else if (to !== undefined) {
    data.closedAt = null;
    data.resolution = null;
  }
  const changed = to !== undefined && to !== before.status;
  const [task] = await prisma.$transaction([
    prisma.task.update({ where: { id: before.id }, data }),
    ...(changed ? [eventOp(before.id, "status", by, { from: before.status, to, note })] : []),
  ]);
  return task;
}
