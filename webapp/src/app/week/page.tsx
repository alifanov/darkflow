import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { readHypotheses, readTuning, type Hypothesis, type Stage } from "@/lib/project-docs";
import { TuningRevertButton } from "@/components/TuningRevertButton";

export const dynamic = "force-dynamic";

const COLUMNS: { title: string; stages: Stage[] }[] = [
  { title: "Наблюдаем", stages: ["tracking"] },
  { title: "Тестируем", stages: ["testing"] },
  { title: "Замеряем", stages: ["measuring"] },
  { title: "Решено за неделю", stages: ["confirmed", "refuted", "abandoned"] },
];
const VERDICT: Record<string, { label: string; color: string }> = {
  confirmed: { label: "подтвердилась", color: "var(--green)" },
  refuted: { label: "не подтвердилась", color: "var(--red)" },
  abandoned: { label: "брошена", color: "var(--muted)" },
};
// ponytail: first N per column in ledger order (newest first); a "show all" toggle if the owner asks.
const SHOWN = 6;
const money = (n: number) => `${n < 0 ? "−" : ""}$${Math.abs(Math.round(n)).toLocaleString("ru-RU")}`;
const day = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "short" });

function H2({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "var(--muted)" }}>
      <span className="inline-block h-2 w-2 rounded-sm" style={{ background: "var(--accent)" }} />
      {children}
    </h2>
  );
}

function BetCard({ h }: { h: Hypothesis }) {
  const v = VERDICT[h.stage];
  return (
    <div className="flex flex-col gap-1 rounded-lg px-3 py-2.5 text-sm" style={{ background: "var(--surface)" }}>
      <span className="font-mono text-xs" style={{ color: "var(--muted)" }}>{h.id}</span>
      <span className="leading-snug">{h.bet}</span>
      <span className="text-xs" style={{ color: v?.color ?? "var(--muted)" }}>
        {v ? v.label : h.stage === "tracking" ? `сигнал ${h.evidence ?? "—"}` : h.until ? `до ${day(h.until)}` : h.metric ?? ""}
      </span>
    </div>
  );
}

// «Неделя»: what the loop bets on, per project, from the routines' JSON snapshots.
export default async function WeekPage() {
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const projects = await prisma.project.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    select: {
      id: true, name: true, localPath: true,
      analyticsSnapshots: { orderBy: { capturedAt: "desc" }, take: 1, select: { profit7d: true } },
    },
  });
  const [shipped, waiting] = await Promise.all([
    prisma.issue.count({ where: { project: { active: true }, status: "closed", closedAt: { gte: weekAgo } } }),
    prisma.issue.count({ where: { project: { active: true }, OR: [{ status: "needs-human" }, { status: "proposed", heldReason: null }] } }),
  ]);
  const rows = await Promise.all(
    projects.map(async (p) => ({ ...p, hyp: await readHypotheses(p.localPath), tuning: await readTuning(p.localPath) })),
  );

  const profits = rows.map((r) => r.analyticsSnapshots[0]?.profit7d).filter((n): n is number => n != null);
  const inWork = rows.flatMap((r) => r.hyp?.items ?? []).filter((h) => h.stage === "testing" || h.stage === "measuring").length;
  const tiles = [
    { n: profits.length ? money(profits.reduce((a, b) => a + b, 0)) : "—", label: "прибыль за 7 дней" },
    { n: String(shipped), label: "выкачено задач" },
    { n: String(inWork), label: "ставок в работе" },
    { n: String(waiting), label: "ждут тебя", amber: waiting > 0 },
  ];

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-[32px] font-bold tracking-tight">Неделя</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="flex flex-col gap-1 rounded-2xl px-5 py-4" style={{ background: "var(--surface)" }}>
            <span className="font-mono text-[32px] font-semibold" style={{ color: t.amber ? "var(--yellow)" : "var(--text)" }}>{t.n}</span>
            <span className="text-sm" style={{ color: "var(--muted)" }}>{t.label}</span>
          </div>
        ))}
      </div>

      {rows.map((r) => {
        const items = r.hyp?.items ?? [];
        const recent = (h: Hypothesis) => !!h.closedAt && new Date(h.closedAt) >= weekAgo;
        const changes = (r.tuning?.history ?? []).filter((c) => new Date(c.date) >= weekAgo);
        return (
          <section key={r.id} className="flex flex-col gap-3">
            <H2>
              <Link href={`/projects/${r.id}`} className="hover:underline">{r.name}</Link>
            </H2>
            {!r.hyp ? (
              <p className="text-sm" style={{ color: "var(--muted)" }}>
                {r.localPath ? "Снимка ставок ещё нет — его пишет plan-hypotheses (раз в неделю)." : "Не задан путь на диске — снимок ставок негде прочитать."}
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                {COLUMNS.map((c, i) => {
                  const bets = items.filter((h) => c.stages.includes(h.stage) && (i < 3 || recent(h)));
                  return (
                    <div key={c.title} className="flex flex-col gap-2">
                      <span className="flex items-center gap-1.5 text-sm font-medium">
                        {c.title}
                        <span style={{ color: "var(--muted)" }}>{bets.length}</span>
                        {i < 3 && <span aria-hidden="true" className="ml-auto hidden md:inline" style={{ color: "var(--muted)" }}>→</span>}
                      </span>
                      {bets.slice(0, SHOWN).map((h, j) => <BetCard key={`${h.id}-${j}`} h={h} />)}
                      {bets.length > SHOWN && (
                        <span className="text-xs" style={{ color: "var(--muted)" }}>
                          ещё {bets.length - SHOWN} — в docs/state/hypotheses.md
                        </span>
                      )}
                      {bets.length === 0 && <span className="text-xs" style={{ color: "var(--muted)" }}>—</span>}
                    </div>
                  );
                })}
              </div>
            )}
            {changes.map((c) => (
              <div key={c.date + c.param} className="flex flex-wrap items-center gap-3 rounded-lg px-4 py-3 text-sm" style={{ background: "var(--surface)" }}>
                <span style={{ color: "var(--muted)" }}>Retro {day(c.date)} поменял</span>
                <span className="font-medium">{c.param}</span>
                <span className="font-mono">{c.from} → {c.to}</span>
                <span className="min-w-0 flex-1 truncate text-xs" style={{ color: "var(--muted)" }} title={c.why}>{c.why}</span>
                <TuningRevertButton projectId={r.id} change={c} />
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
