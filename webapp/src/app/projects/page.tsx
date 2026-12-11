import Link from "next/link";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { GhTokenForm } from "@/components/GhTokenForm";
import { formatUsd } from "@/lib/money";
import { ProfitWeeksChart, type WeekPoint } from "@/components/ProfitWeeksChart";

export const dynamic = "force-dynamic";

const WAITING = ["proposed", "needs-human"];
const WEEKS = 12;
const WEEK_MS = 7 * 86_400_000;

// Each snapshot already carries a 7-day window, so the last snapshot of every 7-day bucket
// counted back from now gives WEEKS non-overlapping weeks of profit.
async function weeklyProfit(projectIds: string[]): Promise<Map<string, WeekPoint[]>> {
  const out = new Map<string, WeekPoint[]>();
  if (projectIds.length === 0) return out;
  // profit7d exists only on recent snapshots; older ones are rebuilt from the same parts.
  const rows = await prisma.$queryRaw<{ projectId: string; bucket: number; profit: number }[]>`
    SELECT DISTINCT ON ("projectId", bucket) "projectId", bucket, profit
    FROM (
      SELECT "projectId", "capturedAt",
             COALESCE("profit7d", "revenue7d" - COALESCE("adsSpend7d", 0) - COALESCE("otherSpend7d", 0)
                      - COALESCE("fixedCosts7d", 0)) AS profit,
             floor(extract(epoch FROM now() - "capturedAt") / 604800)::int AS bucket
      FROM "AnalyticsSnapshot"
      WHERE "projectId" IN (${Prisma.join(projectIds)}) AND "revenue7d" IS NOT NULL
        AND "capturedAt" > ${new Date(Date.now() - WEEKS * WEEK_MS)}
    ) s
    ORDER BY "projectId", bucket, "capturedAt" DESC`;
  const now = Date.now();
  for (const id of projectIds) {
    const byBucket = new Map(rows.filter((r) => r.projectId === id).map((r) => [r.bucket, r.profit]));
    out.set(
      id,
      Array.from({ length: WEEKS }, (_, i) => {
        const bucket = WEEKS - 1 - i;
        const end = new Date(now - bucket * WEEK_MS);
        return {
          week: end.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit" }),
          profit: byBucket.get(bucket) ?? null,
        };
      }),
    );
  }
  return out;
}

// Money row: revenue − marketing = profit, all over the last 7 days (the snapshot window).
// Marketing = ads + one-off spend; fixed costs live in profit7d too. Agent spend is a
// subscription and is deliberately not shown here.
function badge(profit: number | null | undefined) {
  if (profit == null) return { text: "нет выручки", bg: "#3a3322", fg: "#f2cf8a" };
  if (profit > 0) return { text: "в плюсе", bg: "#264034", fg: "#9be3b9" };
  if (profit < 0) return { text: "в минусе", bg: "#572c27", fg: "#f6a49b" };
  return { text: "в ноль", bg: "var(--surface-2)", fg: "var(--muted)" };
}

export default async function ProjectsPage() {
  const [projects, settings] = await Promise.all([
    prisma.project.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        domain: true,
        active: true,
        _count: { select: { tasks: { where: { status: { in: WAITING } } } } },
        analyticsSnapshots: {
          orderBy: { capturedAt: "desc" },
          take: 1,
          select: { revenue7d: true, adsSpend7d: true, otherSpend7d: true, profit7d: true },
        },
      },
    }),
    prisma.settings.findUnique({ where: { id: "global" } }),
  ]);
  const active = projects.filter((p) => p.active);
  const paused = projects.filter((p) => !p.active);
  const weeks = await weeklyProfit(active.map((p) => p.id));

  const sectionTitle = (text: string, color: string) => (
    <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "var(--muted)" }}>
      <span className="inline-block h-2 w-2 rounded-sm" style={{ background: color }} />
      {text}
    </h2>
  );

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-[32px] font-bold tracking-tight">Проекты</h1>

      <section className="flex flex-col gap-3.5">
        {sectionTitle("Активные · деньги за 7 дней", "var(--accent)")}
        {active.length === 0 && <p style={{ color: "var(--muted)" }}>Активных проектов нет.</p>}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {active.map((p) => {
            const s = p.analyticsSnapshots[0];
            const marketing = s ? (s.adsSpend7d ?? 0) + (s.otherSpend7d ?? 0) : null;
            const b = badge(s?.profit7d);
            const cell = "font-mono text-2xl font-medium";
            return (
              <Link
                key={p.id}
                href={`/tasks?project=${p.id}&status=open`}
                className="flex flex-col gap-4 rounded-2xl px-5 py-5 transition-colors hover:brightness-110"
                style={{ background: "var(--surface)", color: "var(--text)" }}
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-xl font-semibold">{p.name}</span>
                  {p.domain && (
                    <span className="truncate font-mono text-xs" style={{ color: "var(--muted)" }}>
                      {p.domain.replace(/^https?:\/\//, "")}
                    </span>
                  )}
                  {p._count.tasks > 0 && (
                    <span className="ml-auto whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: "#3a3322", color: "#f2cf8a" }}>
                      {p._count.tasks} ждут тебя
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-baseline gap-x-3.5 gap-y-1.5 rounded-xl px-4 py-3.5" style={{ background: "var(--bg)" }}>
                  <b className={cell}>{s?.revenue7d == null ? "?" : formatUsd(s.revenue7d)}</b>
                  <span className="font-mono text-xl" style={{ color: "var(--muted)" }}>−</span>
                  <b className={cell}>{marketing == null ? "—" : formatUsd(marketing)}</b>
                  <span className="font-mono text-xl" style={{ color: "var(--muted)" }}>=</span>
                  <b className={cell} style={{ color: b.fg }}>{formatUsd(s?.profit7d)}</b>
                  <span className="text-[13px]" style={{ color: "var(--muted)" }}>выручка</span>
                  <span />
                  <span className="text-[13px]" style={{ color: "var(--muted)" }}>маркетинг</span>
                  <span />
                  <span className="justify-self-start rounded-full px-2 py-0.5 text-xs font-semibold" style={{ background: b.bg, color: b.fg }}>
                    {b.text}
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[13px]" style={{ color: "var(--muted)" }}>прибыль по неделям · {WEEKS} нед.</span>
                  <ProfitWeeksChart data={weeks.get(p.id) ?? []} />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {paused.length > 0 && (
        <section className="flex flex-col gap-3.5">
          {sectionTitle(`На паузе · ${paused.length}`, "var(--muted)")}
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {paused.map((p) => (
              <Link
                key={p.id}
                href={`/projects/${p.id}?tab=settings`}
                className="flex items-center gap-2.5 rounded-lg px-3.5 py-3 hover:brightness-110"
                style={{ background: "var(--surface)", color: "var(--text)" }}
              >
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                {p._count.tasks > 0 && (
                  <span className="font-mono text-xs" style={{ color: "var(--muted)" }}>
                    {p._count.tasks}
                  </span>
                )}
              </Link>
            ))}
          </div>
          <span className="text-sm" style={{ color: "var(--muted)" }}>
            Включить проект — в его настройках, галочка «Routines active».
          </span>
        </section>
      )}

      <section className="flex flex-col gap-2 pt-2" style={{ borderTop: "1px solid var(--border)" }}>
        <GhTokenForm hasToken={!!settings?.ghToken} />
        <span className="text-sm" style={{ color: "var(--muted)" }}>
          Новый проект подключается установщиком: <code className="font-mono">install.sh --name &quot;…&quot;</code> в папке проекта.
        </span>
      </section>
    </div>
  );
}
