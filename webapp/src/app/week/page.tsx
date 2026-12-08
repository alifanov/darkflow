import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { hypothesesOf, type Hypothesis, type Stage } from "@/lib/hypotheses";
import { TuningRow } from "@/components/TuningRevertButton";

export const dynamic = "force-dynamic";

const COLUMNS: { title: string; stages: Stage[] }[] = [
  { title: "Наблюдаем", stages: ["tracking"] },
  { title: "Тестируем", stages: ["testing"] },
  { title: "Замеряем", stages: ["measuring"] },
  { title: "Решено", stages: ["confirmed", "refuted", "abandoned"] },
];
const VERDICT: Record<string, string> = { confirmed: "да", refuted: "нет", abandoned: "брошена" };
// ponytail: first N per column in ledger order (newest first); a "show all" toggle if the owner asks.
const SHOWN = 6;
const money = (n: number) => `${n < 0 ? "−" : ""}$${Math.abs(Math.round(n)).toLocaleString("ru-RU")}`;
const day = (d: Date | string) => new Date(d).toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
// Older snapshots have no `name`: the bet's first clause, cut at a word boundary.
function label(h: Hypothesis): string {
  if (h.name) return h.name;
  const clause = h.bet.split(/\s[—–:(]\s?|[.;]/)[0].trim() || h.id;
  return clause.length <= 48 ? clause : `${clause.slice(0, 48).replace(/\s+\S*$/, "")}…`;
}

type OpenTask = { title: string; body: string | null; status: string; gate: string | null; heldReason: string | null; verifyFails: number; hypothesis: { key: string } | null };
const waits = (t: OpenTask) => t.status === "needs-human" || (t.status === "proposed" && !!t.gate && !t.heldReason);

// The flag on a bet card: what its open task needs, or that its window is over.
function flagOf(h: Hypothesis, tasks: OpenTask[], today: string): { text: string; tone: "warn" | "done" } | null {
  if (VERDICT[h.stage]) return { text: VERDICT[h.stage], tone: "done" };
  if (h.until && h.until < today) return { text: "просрочено", tone: "warn" };
  const mine = tasks.filter((t) => t.hypothesis?.key === h.id);
  const fails = Math.max(0, ...mine.map((t) => t.verifyFails));
  if (fails >= 2) return { text: `ревью ×${fails}`, tone: "warn" };
  if (mine.some(waits)) return { text: "ждёт тебя", tone: "warn" };
  return null;
}

function H2({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "var(--muted)" }}>
      <span className="inline-block h-2 w-2 rounded-sm" style={{ background: "var(--accent)" }} />
      {children}
    </h2>
  );
}

// «Неделя»: what the loop bets on, per project, from the routines' JSON snapshots.
export default async function WeekPage() {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  const today = now.toISOString().slice(0, 10);
  const projects = await prisma.project.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      localPath: true,
      revenueManualMonthly: true,
      tuningChanges: { where: { at: { gte: weekAgo }, revertedAt: null, actor: { not: "owner" } }, orderBy: { at: "desc" }, select: { id: true, param: true, from: true, to: true, why: true } },
      analyticsSnapshots: { orderBy: { capturedAt: "desc" }, take: 1, select: { profit7d: true, revenue7d: true } },
      tasks: {
        where: { status: { not: "closed" } },
        select: { title: true, body: true, status: true, gate: true, heldReason: true, verifyFails: true, hypothesis: { select: { key: true } } },
      },
    },
  });
  const shipped = await prisma.task.count({ where: { project: { active: true }, resolution: "done", closedAt: { gte: weekAgo } } });
  const rows = await Promise.all(projects.map(async (p) => ({ ...p, hyp: await hypothesesOf(p.id) })));

  const all = rows.flatMap((r) => r.hyp?.items ?? []);
  const profits = rows.map((r) => r.analyticsSnapshots[0]?.profit7d).filter((n): n is number => n != null);
  const overdue = all.filter((h) => (h.stage === "testing" || h.stage === "measuring") && h.until && h.until < today).length;
  const tiles = [
    { n: profits.length ? money(profits.reduce((a, b) => a + b, 0)) : "—", label: "прибыль за 7 дн" },
    { n: String(shipped), label: "выкачено задач", color: "var(--green)" },
    { n: String(all.filter((h) => h.stage === "testing" || h.stage === "measuring").length), label: "ставки в работе" },
    { n: String(overdue), label: "вердикт просрочен", color: overdue ? "var(--yellow)" : undefined },
  ];
  const changes = rows.flatMap((r) => r.tuningChanges.map((c) => ({ r, c })));
  const noRevenue = rows.filter((r) => r.revenueManualMonthly == null && r.analyticsSnapshots[0]?.revenue7d == null);

  return (
    <div className="flex flex-col gap-7">
      <h1 className="text-[32px] font-bold tracking-tight">
        Неделя{" "}
        <span style={{ color: "var(--muted)", fontWeight: 400 }}>
          · {day(weekAgo)} – {day(now)}
        </span>
      </h1>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="flex flex-col gap-1.5 rounded-xl p-4" style={{ background: "var(--surface)" }}>
            <span className="font-mono text-[28px] font-medium leading-none" style={{ color: t.color ?? "var(--text)" }}>
              {t.n}
            </span>
            <span className="text-[13px]" style={{ color: "#c9d0da" }}>
              {t.label}
            </span>
          </div>
        ))}
      </div>

      {rows.map((r) => {
        const items = r.hyp?.items ?? [];
        return (
          <section key={r.id} className="flex flex-col gap-3">
            <H2>
              Ставки ·{" "}
              <Link href={`/projects/${r.id}`} className="hover:underline">
                {r.name}
              </Link>
            </H2>
            {!items.length ? (
              <p className="text-sm" style={{ color: "var(--muted)" }}>
                Ставок и наблюдений пока нет — их заводят аудиты (df obs / df hyp), кандидатов ранжирует plan-hypotheses.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-4 rounded-2xl p-4 md:grid-cols-4" style={{ border: "1px solid var(--border)" }}>
                {COLUMNS.map((c, i) => {
                  const bets = items.filter((h) => c.stages.includes(h.stage) && (i < 3 || (!!h.closedAt && new Date(h.closedAt) >= weekAgo)));
                  return (
                    <div key={c.title} className="flex flex-col gap-2">
                      <span className="flex items-center gap-1.5 text-sm font-semibold">
                        {c.title}
                        <span className="font-mono font-normal" style={{ color: "var(--muted)" }}>
                          {bets.length}
                        </span>
                        {i < 3 && (
                          <span aria-hidden="true" className="ml-auto hidden md:inline" style={{ color: "var(--muted)" }}>
                            →
                          </span>
                        )}
                      </span>
                      {bets.slice(0, SHOWN).map((h, j) => {
                        const f = flagOf(h, r.tasks, today);
                        return (
                          <div
                            key={`${h.id}-${j}`}
                            title={h.bet}
                            className="flex flex-col gap-1 rounded-[10px] px-3.5 py-3"
                            style={{ background: f?.tone === "warn" ? "#3a3322" : f?.tone === "done" ? "#264034" : "var(--surface)" }}
                          >
                            <span className="font-mono text-xs" style={{ color: "var(--muted)" }}>
                              {h.id}
                            </span>
                            <span className="leading-snug">{label(h)}</span>
                            {f && (
                              <span className="text-xs font-medium" style={{ color: f.tone === "done" ? "#9be3b9" : "#f2cf8a" }}>
                                {f.text}
                              </span>
                            )}
                          </div>
                        );
                      })}
                      {bets.length > SHOWN && (
                        <span className="text-xs" style={{ color: "var(--muted)" }}>
                          ещё {bets.length - SHOWN} — в docs/state/hypotheses.md
                        </span>
                      )}
                      {bets.length === 0 && (
                        <span className="text-xs" style={{ color: "var(--muted)" }}>
                          —
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}

      {(changes.length > 0 || noRevenue.length > 0) && (
        <section className="flex flex-col gap-2">
          <H2>Цикл поменял настройку</H2>
          {changes.map(({ r, c }) => (
            <TuningRow key={c.id} projectId={r.id} change={c} project={r.name} />
          ))}
          {noRevenue.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-3 rounded-xl px-4 py-3" style={{ background: "#3a3322" }}>
              <span className="flex-1">{r.name} не знает свою выручку</span>
              <Link href={`/projects/${r.id}?tab=settings`} className="rounded-lg px-3 py-1.5 text-sm font-semibold" style={{ background: "var(--yellow)", color: "#1a1408" }}>
                Подключить
              </Link>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
