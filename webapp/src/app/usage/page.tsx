import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { ROUTINE_LABEL_RU } from "@/lib/routines";

export const dynamic = "force-dynamic";

const PERIODS = { "7": "7 дн", "30": "30 дн", "90": "90 дн" } as const;
type Period = keyof typeof PERIODS;
const dayKey = (d: Date) => d.toLocaleDateString("sv-SE"); // YYYY-MM-DD, local time
const dayRu = (d: Date) => d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
const tokens = (n: number) => (n >= 1e6 ? `${Math.round(n / 1e6)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));

// «Расходы на агентов»: what the subscription is spent on — by day and by routine. Reached from
// «Активность»; not profit (the subscription is not a project cost).
export default async function UsagePage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const { days: raw } = await searchParams;
  const period: Period = raw && raw in PERIODS ? (raw as Period) : "30";
  const days = Number(period);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));

  const runs = await prisma.routineLog.findMany({
    where: { timestamp: { gte: start }, costUsd: { gt: 0 } },
    select: { routine: true, costUsd: true, totalTokens: true, timestamp: true },
  });

  const total = runs.reduce((s, r) => s + (r.costUsd ?? 0), 0);
  const byDay = new Map<string, number>();
  const byRoutine = new Map<string, number>();
  for (const r of runs) {
    byDay.set(dayKey(r.timestamp), (byDay.get(dayKey(r.timestamp)) ?? 0) + (r.costUsd ?? 0));
    byRoutine.set(r.routine, (byRoutine.get(r.routine) ?? 0) + (r.costUsd ?? 0));
  }
  const series = Array.from({ length: days }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    return { d, v: byDay.get(dayKey(d)) ?? 0 };
  });
  const peak = Math.max(1, ...series.map((s) => s.v));
  const top = [...byRoutine].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const tiles = [
    { n: `$${Math.round(total)}`, label: `за ${PERIODS[period]}` },
    { n: `$${(total / days).toFixed(2)}`, label: "в среднем в день" },
    { n: tokens(runs.reduce((s, r) => s + (r.totalTokens ?? 0), 0)), label: "токенов" },
  ];
  const ticks = [series[0], series[Math.floor(days / 2)], series[days - 1]];

  return (
    <div className="flex max-w-4xl flex-col gap-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[32px] font-bold tracking-tight">Расходы на агентов</h1>
        <nav aria-label="Период" className="flex gap-1 rounded-xl p-1" style={{ background: "var(--surface)" }}>
          {(Object.keys(PERIODS) as Period[]).map((p) => (
            <Link
              key={p}
              href={`/usage?days=${p}`}
              aria-current={p === period ? "page" : undefined}
              className="rounded-lg px-3 py-1.5 text-sm"
              style={{ background: p === period ? "var(--surface-2)" : "transparent", color: p === period ? "var(--text)" : "var(--muted)" }}
            >
              {PERIODS[p]}
            </Link>
          ))}
        </nav>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {tiles.map((t) => (
          <div key={t.label} className="flex flex-col gap-1.5 rounded-xl p-4" style={{ background: "var(--surface)" }}>
            <span className="font-mono text-[28px] font-medium leading-none">{t.n}</span>
            <span className="text-[13px]" style={{ color: "#c9d0da" }}>
              {t.label}
            </span>
          </div>
        ))}
      </div>

      <figure className="flex flex-col gap-2 rounded-2xl p-5" style={{ background: "var(--surface)" }}>
        <figcaption className="text-sm font-semibold">По дням</figcaption>
        <div
          role="img"
          aria-label={`Расход по дням, максимум $${peak.toFixed(2)}`}
          className="flex h-[120px] items-end gap-[3px]"
        >
          {series.map((s) => (
            <span
              key={dayKey(s.d)}
              title={`${dayRu(s.d)} · $${s.v.toFixed(2)}`}
              className="min-w-0 flex-1 rounded-t-[3px]"
              style={{ height: s.v ? `${Math.max(4, (s.v / peak) * 110)}px` : "3px", background: s.v ? "var(--accent)" : "#3b4250" }}
            />
          ))}
        </div>
        <div className="flex justify-between font-mono text-xs" style={{ color: "var(--muted)" }}>
          {ticks.map((t) => (
            <span key={dayKey(t.d)}>{dayRu(t.d)}</span>
          ))}
        </div>
      </figure>

      <section className="flex flex-col gap-2.5">
        <h2 className="text-base font-semibold">Больше всего тратят</h2>
        {top.length === 0 && (
          <span className="text-sm" style={{ color: "var(--muted)" }}>
            За период агенты не запускались.
          </span>
        )}
        {top.map(([name, v]) => (
          <div key={name} className="grid grid-cols-[minmax(0,240px)_1fr_56px] items-center gap-3">
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-mono text-sm">{name}</span>
              <span className="truncate text-xs" style={{ color: "var(--muted)" }}>
                {ROUTINE_LABEL_RU[name] ?? ""}
              </span>
            </span>
            <span className="h-2.5 rounded" style={{ background: "#3b4250" }}>
              <span className="block h-full rounded" style={{ width: `${(v / top[0][1]) * 100}%`, background: "var(--accent)" }} />
            </span>
            <span className="text-right font-mono text-sm">${Math.round(v)}</span>
          </div>
        ))}
      </section>

      <p className="text-sm" style={{ color: "var(--muted)" }}>
        Это подписка на агентов: в прибыль проектов не входит.
      </p>
    </div>
  );
}
