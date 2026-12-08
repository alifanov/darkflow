import { prisma } from "@/lib/prisma";
import { tuningOf } from "@/lib/tuning";
import { eventOp, type Caller } from "@/lib/task-events";
import { decide, streakOf, type Kind } from "@/lib/streak";

export const KINDS = ["incident", "defect", "signal"] as const;
export const isKind = (k: unknown): k is Kind => typeof k === "string" && (KINDS as readonly string[]).includes(k);

// The routine that saw it: routine:<name> → <name>; a sighting without a routine is the caller.
const sourceOf = (by: Caller, explicit?: string) => explicit?.trim() || by.actor.replace(/^routine:/, "");

// `df obs seen`: record one sighting and answer what to do next (see decide()).
export async function recordSighting(
  projectId: string,
  input: { key: string; kind: Kind; title: string; note?: string; source?: string },
  by: Caller,
) {
  const source = sourceOf(by, input.source);
  const obs = await prisma.observation.upsert({
    where: { projectId_key: { projectId, key: input.key } },
    create: { projectId, key: input.key, kind: input.kind, title: input.title },
    update: { kind: input.kind, title: input.title, lastSeen: new Date() },
    include: { task: { select: { number: true, status: true } }, hypothesis: { select: { key: true } } },
  });
  await prisma.observationSighting.create({ data: { observationId: obs.id, source, runId: by.runId, note: input.note?.slice(0, 2000) ?? null } });

  const [mine, runs, today] = await Promise.all([
    prisma.observationSighting.findMany({ where: { observationId: obs.id, source, runId: { not: null } }, select: { runId: true } }),
    // Runs that actually ran the agent (skipped probes neither see nor miss anything).
    prisma.routineLog.findMany({
      where: { projectId, routine: source, runId: { not: null }, outcome: { in: ["ok", "fail"] } },
      orderBy: { timestamp: "desc" },
      take: 10,
      select: { runId: true },
    }),
    prisma.observationSighting.findMany({
      where: { observationId: obs.id, at: { gte: new Date(Date.now() - 86_400_000) } },
      distinct: ["source"],
      select: { source: true },
    }),
  ]);
  const streak = streakOf(runs.map((r) => r.runId!), new Set(mine.map((s) => s.runId!)), by.runId);
  const decision = decide({ kind: input.kind, status: obs.status, task: obs.task, hypothesis: !!obs.hypothesis, streak, sources: today.length, runs: (await tuningOf(projectId)).obsRuns });

  // Seen again after its task closed: a regression. Unlink, so the new task can take it; the old
  // task keeps a `regressed` event, so the link is not lost (retro counts these).
  if (decision === "file-task" && obs.taskId) {
    await prisma.$transaction([
      prisma.observation.update({ where: { id: obs.id }, data: { taskId: null, status: "open" } }),
      eventOp(obs.taskId, "regressed", by, { note: obs.key }),
    ]);
  }

  return {
    decision,
    key: obs.key,
    streak,
    sources: today.length,
    ...(decision === "linked" && { task: obs.task!.number }),
    ...(obs.hypothesis && { hypothesis: obs.hypothesis.key }),
  };
}

// "a, b" | ["a","b"] → keys
export const keyList = (v: unknown): string[] =>
  (Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : []).map((s) => String(s).trim()).filter(Boolean);
