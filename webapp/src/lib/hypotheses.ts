import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const STAGES = ["testing", "measuring", "confirmed", "refuted", "abandoned"] as const;
export const VERDICTS = new Set(["confirmed", "refuted", "abandoned"]);
export const isStage = (s: unknown): s is (typeof STAGES)[number] => typeof s === "string" && (STAGES as readonly string[]).includes(s);

export const STAGE_RU: Record<string, string> = { testing: "проверяем", measuring: "измеряем", confirmed: "подтверждена", refuted: "опровергнута", abandoned: "брошена" };
export const STAGE_TONE: Record<string, "cyan" | "amber" | "green" | "red" | "grey"> = { testing: "cyan", measuring: "amber", confirmed: "green", refuted: "red", abandoned: "grey" };

// Text fields a caller may set (`df hyp create/set --<flag>`), API name → column.
export const TEXT_FIELDS = ["name", "bet", "metric", "baseline", "method", "surface", "ownerAudit", "minData", "rollback", "before", "after", "source", "notes"] as const;

// Build the column values from a request body; rejects a bad stage/date with a message.
export function hypothesisData(b: Record<string, unknown>): { data: Prisma.HypothesisUpdateInput } | { error: string } {
  const data: Prisma.HypothesisUpdateInput = {};
  const set = data as Record<string, unknown>;
  for (const f of TEXT_FIELDS) if (typeof b[f] === "string") set[f] = (b[f] as string).trim() || null;
  if (set.bet === null) delete set.bet; // the bet itself is never blanked
  if (b.stage !== undefined) {
    if (!isStage(b.stage)) return { error: `stage must be one of: ${STAGES.join(", ")}` };
    data.stage = b.stage;
    data.closedAt = VERDICTS.has(b.stage) ? new Date() : null;
  }
  if (b.until !== undefined) {
    const d = b.until ? new Date(String(b.until)) : null;
    if (d && isNaN(d.getTime())) return { error: "until must be an ISO date" };
    data.until = d;
  }
  if (b.moneySpent !== undefined) {
    const m = Number(b.moneySpent);
    if (!Number.isFinite(m)) return { error: "moneySpent must be a number" };
    data.moneySpent = m;
  }
  return { data };
}

// H-NNN, next free number in the project (keys like "H-client-track-dark" from the old ledger are
// kept as they are and skipped here). Retries the unique race like tasks do.
export async function createHypothesis(projectId: string, data: Omit<Prisma.HypothesisUncheckedCreateInput, "projectId" | "key">) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const keys = await prisma.hypothesis.findMany({ where: { projectId, key: { startsWith: "H-" } }, select: { key: true } });
    const max = Math.max(0, ...keys.map((k) => Number(/^H-(\d+)$/.exec(k.key)?.[1] ?? 0)));
    const key = `H-${String(max + 1).padStart(3, "0")}`;
    try {
      return await prisma.hypothesis.create({ data: { ...data, projectId, key } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && attempt < 4) continue;
      throw e;
    }
  }
  throw new Error("unreachable");
}

// The Week / Retro boards in the shape the old hypotheses.json snapshot had. «Наблюдаем»
// (stage "tracking") is now the project's open signal observations.
export async function hypothesesOf(projectId: string): Promise<HypothesesSnapshot> {
  const [hs, os] = await Promise.all([
    prisma.hypothesis.findMany({ where: { projectId }, orderBy: { createdAt: "desc" } }),
    prisma.observation.findMany({
      where: { projectId, kind: "signal", status: "open" },
      orderBy: { lastSeen: "desc" },
      select: { key: true, title: true, _count: { select: { sightings: true } } },
    }),
  ]);
  const ymd = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
  return {
    updatedAt: new Date().toISOString(),
    items: [
      ...os.map((o) => ({ id: o.key, name: null, bet: o.title, stage: "tracking" as const, evidence: `${o._count.sightings}×`, metric: null, until: null, closedAt: null })),
      ...hs.map((h) => ({ id: h.key, name: h.name, bet: h.bet, stage: h.stage as Stage, evidence: null, metric: h.metric, until: ymd(h.until), closedAt: ymd(h.closedAt) })),
    ],
  };
}

// The Week / Retro board item — the shape the old hypotheses.json snapshot had.
export type Stage = "tracking" | "testing" | "measuring" | "confirmed" | "refuted" | "abandoned";
export type Hypothesis = {
  id: string;
  name?: string | null; // 2–4 word label for the Week board; older snapshots lack it
  bet: string;
  stage: Stage;
  evidence?: string | null; // "2/3" while tracking
  metric?: string | null;
  until?: string | null; // YYYY-MM-DD — testing/measuring deadline
  closedAt?: string | null; // YYYY-MM-DD — verdict date
};
export type HypothesesSnapshot = { updatedAt: string; items: Hypothesis[] };