import { prisma } from "@/lib/prisma";
import { tuningOf } from "@/lib/tuning";
import { eventOp, type Caller } from "@/lib/task-events";
import { decide, streakOf, type Kind } from "@/lib/streak";

export const KINDS = ["incident", "defect", "signal"] as const;
export const isKind = (k: unknown): k is Kind => typeof k === "string" && (KINDS as readonly string[]).includes(k);

// Area: product = users, money, growth (funnel, conversion, demand, acquisition, UX);
// tech = code, infra, performance, security. Orthogonal to kind.
export const AREAS = ["product", "tech"] as const;
export type Area = (typeof AREAS)[number];
export const isArea = (a: unknown): a is Area => typeof a === "string" && (AREAS as readonly string[]).includes(a);
// No --area given: the routine that saw it decides. ponytail: a name list, add routines here as they appear.
const PRODUCT_SOURCES = new Set(["analytics-review", "ads-review", "seo-check", "check-ux", "check-design", "mailbox", "mailbox-check", "plan-hypotheses", "retro"]);
// Russian UI labels (webapp copy is Russian), shared by the list and the detail page.
export const KIND_RU: Record<string, string> = { incident: "инцидент", defect: "дефект", signal: "сигнал" };
export const KIND_TONE: Record<string, "red" | "amber" | "cyan"> = { incident: "red", defect: "amber", signal: "cyan" };
export const AREA_RU: Record<string, string> = { product: "продукт", tech: "техника" };
export const OBS_STATUSES = ["open", "promoted", "dismissed"] as const;
export const OBS_STATUS_RU: Record<string, string> = { open: "открыто", promoted: "в работе", dismissed: "отклонено" };
const areaOf = (source: string): Area => (PRODUCT_SOURCES.has(source) ? "product" : "tech");

// The routine that saw it: routine:<name> → <name>; a sighting without a routine is the caller.
const sourceOf = (by: Caller, explicit?: string) => explicit?.trim() || by.actor.replace(/^routine:/, "");

// `df obs seen`: record one sighting and answer what to do next (see decide()).
export async function recordSighting(
  projectId: string,
  input: { key: string; kind: Kind; title: string; note?: string; source?: string; area?: Area },
  by: Caller,
) {
  const source = sourceOf(by, input.source);
  const obs = await prisma.observation.upsert({
    where: { projectId_key: { projectId, key: input.key } },
    create: { projectId, key: input.key, kind: input.kind, title: input.title, area: input.area ?? areaOf(source) },
    // An existing area is kept unless given explicitly — a manual reclassification sticks.
    update: { kind: input.kind, title: input.title, lastSeen: new Date(), ...(input.area && { area: input.area }) },
    include: { tasks: { orderBy: { number: "desc" }, select: { id: true, number: true, status: true } }, hypothesis: { select: { key: true } } },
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
  const openTask = obs.tasks.find((t) => t.status !== "closed") ?? null;
  const decision = decide({ kind: input.kind, status: obs.status, task: openTask, hypothesis: !!obs.hypothesis, streak, sources: today.length, runs: (await tuningOf(projectId)).obsRuns });

  // Seen again after all its tasks closed: a regression. The old tasks stay linked (history); the
  // newest gets a `regressed` event (retro counts these), once — status "open" marks it done.
  if (decision === "file-task" && obs.status === "promoted" && obs.tasks[0]) {
    await prisma.$transaction([
      prisma.observation.update({ where: { id: obs.id }, data: { status: "open" } }),
      eventOp(obs.tasks[0].id, "regressed", by, { note: obs.key }),
    ]);
  }

  return {
    decision,
    key: obs.key,
    streak,
    sources: today.length,
    ...(decision === "linked" && { task: openTask!.number }),
    ...(obs.hypothesis && { hypothesis: obs.hypothesis.key }),
  };
}

// Link observations (by key) to a task or a hypothesis and mark them promoted.
export async function promote(projectId: string, keys: string[], to: { taskId: string } | { hypothesisId: string }) {
  if (!keys.length) return;
  const where = { projectId, key: { in: keys } };
  if ("hypothesisId" in to) return prisma.observation.updateMany({ where, data: { hypothesisId: to.hypothesisId, status: "promoted" } });
  const ids = await prisma.observation.findMany({ where, select: { id: true } });
  await prisma.task.update({ where: { id: to.taskId }, data: { observations: { connect: ids } } });
  await prisma.observation.updateMany({ where, data: { status: "promoted" } });
}

// "a, b" | ["a","b"] → keys
export const keyList = (v: unknown): string[] =>
  (Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : []).map((s) => String(s).trim()).filter(Boolean);
