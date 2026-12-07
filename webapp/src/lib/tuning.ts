import { prisma } from "@/lib/prisma";
import type { Caller } from "@/lib/task-events";

import { PARAMS } from "@/lib/tuning-params";

export { PARAMS };
export type Param = keyof typeof PARAMS;
export const isParam = (p: unknown): p is Param => typeof p === "string" && p in PARAMS;

const WEEK = 7 * 24 * 3600 * 1000;

export function valuesOf(tuning: unknown): Record<Param, number> {
  const t = (tuning && typeof tuning === "object" ? tuning : {}) as Record<string, unknown>;
  return Object.fromEntries(
    (Object.keys(PARAMS) as Param[]).map((p) => [p, typeof t[p] === "number" ? (t[p] as number) : PARAMS[p].def]),
  ) as Record<Param, number>;
}

export async function tuningOf(projectId: string) {
  const p = await prisma.project.findUnique({ where: { id: projectId }, select: { tuning: true } });
  return valuesOf(p?.tuning);
}

function write(projectId: string, current: Record<Param, number>, param: Param, to: number) {
  const diff = Object.fromEntries(Object.entries({ ...current, [param]: to }).filter(([k, v]) => PARAMS[k as Param].def !== v));
  return prisma.project.update({ where: { id: projectId }, data: { tuning: diff } });
}

// `df tuning set`: bounds always; a routine also gets one change a week (the owner does not).
export async function setTuning(projectId: string, param: Param, to: number, why: string, watch: string | null, by: Caller) {
  const { min, max } = PARAMS[param];
  if (!Number.isInteger(to) || to < min || to > max) return { error: `${param} must be an integer ${min}–${max}` };
  if (by.actor !== "owner") {
    const recent = await prisma.tuningChange.findFirst({
      where: { projectId, actor: { not: "owner" }, revertedAt: null, at: { gte: new Date(Date.now() - WEEK) } },
      select: { param: true, at: true },
    });
    if (recent) return { error: `one tuning change a week: ${recent.param} was changed ${recent.at.toISOString().slice(0, 10)}` };
  }
  const current = await tuningOf(projectId);
  if (current[param] === to) return { error: `${param} is already ${to}` };
  const [, change] = await prisma.$transaction([
    write(projectId, current, param, to),
    prisma.tuningChange.create({ data: { projectId, param, from: current[param], to, why, watch, actor: by.actor } }),
  ]);
  return { change };
}

// The owner's «Откатить»: the value goes back, the change is marked reverted — no agent involved.
export async function revertTuning(changeId: string) {
  const c = await prisma.tuningChange.findUnique({ where: { id: changeId } });
  if (!c || c.revertedAt || !isParam(c.param)) return null;
  const current = await tuningOf(c.projectId);
  await prisma.$transaction([
    write(c.projectId, current, c.param, c.from),
    prisma.tuningChange.update({ where: { id: c.id }, data: { revertedAt: new Date() } }),
  ]);
  return c;
}
