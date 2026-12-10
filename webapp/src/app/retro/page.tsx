import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { TodayRow } from "@/components/TodayRow";
import { TuningRow } from "@/components/TuningRevertButton";
import { effectiveRoutines } from "@/lib/routines";
import { nextRun } from "@/lib/cron-next";

export const dynamic = "force-dynamic";

const STEPS = ["Неделя работы", "Считает метрики", "Ищет повторы"];
const day = (d: Date | string) => new Date(d).toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
const when = (d: Date) => d.toLocaleString("ru-RU", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
// What a shipped task led to, in owner words: its bet's state, else plain «готово».
function resultOf(h: { stage: string; until?: string | null } | undefined): { text: string; color: string } {
  if (!h) return { text: "готово", color: "#9be3b9" };
  if (h.stage === "confirmed") return { text: "подтвердилось", color: "#9be3b9" };
  if (h.stage === "refuted") return { text: "не сработало", color: "var(--red)" };
  if (h.stage === "abandoned") return { text: "брошено", color: "var(--muted)" };
  if (h.stage === "measuring") return { text: h.until ? `замер до ${day(h.until)}` : "замеряем", color: "var(--muted)" };
  if (h.stage === "testing") return { text: "ждёт выкатки", color: "#f2cf8a" };
  return { text: "эффект оценим", color: "var(--muted)" };
}
const RULE_ICON = "M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z";

function H2({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "var(--muted)" }}>
      <span className="inline-block h-2 w-2 rounded-sm" style={{ background: "var(--accent)" }} />
      {children}
    </h2>
  );
}

async function loopNumbers(from: Date, to: Date) {
  const span = { gte: from, lt: to };
  const active = { project: { active: true } };
  const ev = (kind: string | string[]) => ({ task: active, at: span, kind: typeof kind === "string" ? kind : { in: kind } });
  const [shipped, reviewed, passed, reverts, profit] = await Promise.all([
    prisma.task.count({ where: { ...active, resolution: "done", closedAt: span } }),
    prisma.taskEvent.count({ where: ev(["verify-pass", "verify-fail"]) }),
    prisma.taskEvent.count({ where: ev("verify-pass") }),
    // Both the worker's live-check revert and the owner's «Откатить».
    prisma.taskEvent.count({ where: ev("reverted") }),
    prisma.project.findMany({ where: { active: true }, select: { analyticsSnapshots: { orderBy: { capturedAt: "desc" }, take: 1, select: { profit7d: true } } } }),
  ]);
  const profits = profit.map((p) => p.analyticsSnapshots[0]?.profit7d).filter((n): n is number => n != null);
  return { shipped, reviewed, passed, reverts, profit: profits.length ? profits.reduce((a, b) => a + b, 0) : null };
}

// «Что повторялось»: the same trouble seen more than once this week.
// ponytail: three fixed patterns (failed reviews, forbidden-zone stops, a routine erroring); add a
// pattern when retro starts naming a new recurring failure.
async function repeats(since: Date) {
  const active = { project: { active: true } };
  const numbers = (kind: string) =>
    prisma.taskEvent
      .findMany({ where: { kind, task: active, at: { gte: since } }, select: { task: { select: { number: true } } } })
      .then((es) => es.map((e) => e.task.number));
  const [failed, forbidden, errors] = await Promise.all([
    numbers("verify-fail"),
    numbers("forbidden"),
    prisma.routineLog.groupBy({ by: ["routine"], where: { ...active, timestamp: { gte: since }, outcome: "fail" }, _count: true }),
  ]);
  const twice = [...new Set(failed.filter((n, i) => failed.indexOf(n) !== i))];
  const refs = (xs: number[]) => [...new Set(xs)].slice(0, 4).map((n) => `#${n}`).join(" ");
  return [
    { n: twice.length, t: "Ревью не прошло дважды", refs: refs(twice) },
    { n: forbidden.length, t: "Остановка у запретной зоны", refs: refs(forbidden) },
    ...errors.map((e) => ({ n: e._count, t: `${e.routine} падал с ошибкой`, refs: "" })),
  ]
    .filter((r) => r.n >= 2)
    .sort((a, b) => b.n - a.n);
}

// «Разбор цикла»: how the loop itself did this week, what it shipped and what that led to,
// what kept repeating, and the rule changes retro asked for (pending ones are answered here).
export default async function RetroPage() {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  const [cur, rep, lastRetro, pending, past, projects] = await Promise.all([
    loopNumbers(weekAgo, now),
    repeats(weekAgo),
    prisma.routineLog.findFirst({ where: { routine: "retro", costUsd: { gt: 0 } }, orderBy: { timestamp: "desc" }, select: { timestamp: true } }),
    prisma.task.findMany({
      where: { project: { active: true }, source: "retro", status: "proposed" },
      orderBy: { number: "desc" },
      select: { id: true, number: true, title: true, ask: true, project: { select: { name: true, repoUrl: true } } },
    }),
    prisma.task.findMany({
      where: { project: { active: true }, source: "retro", status: { not: "proposed" }, createdAt: { gte: new Date(now.getTime() - 21 * 86_400_000) } },
      orderBy: { number: "desc" },
      take: 6,
      select: { id: true, number: true, title: true, status: true, closedAt: true },
    }),
    prisma.project.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        localPath: true,
        modules: true,
        routineConfigs: true,
        tuningChanges: { where: { at: { gte: weekAgo }, revertedAt: null, actor: { not: "owner" } }, orderBy: { at: "desc" }, select: { id: true, param: true, from: true, to: true, why: true } },
        tasks: {
          where: { resolution: "done", closedAt: { gte: weekAgo } },
          orderBy: { closedAt: "desc" },
          select: { id: true, number: true, title: true, hypothesis: { select: { id: true, name: true, bet: true, stage: true, until: true } } },
        },
      },
    }),
  ]);

  const retroCron = projects.map((p) => effectiveRoutines(p.modules, p.routineConfigs).find((r) => r.name === "retro")).find((r) => r?.enabled)?.cron;
  const next = retroCron ? nextRun(retroCron) : null;
  const tiles = [
    { n: String(cur.shipped), label: "выкачено", color: "var(--green)" },
    { n: cur.profit == null ? "—" : `$${Math.round(cur.profit)}`, label: "заработано за неделю" },
    { n: cur.reviewed ? `${cur.passed} из ${cur.reviewed}` : "—", label: "прошли ревью", color: cur.reviewed && cur.passed < cur.reviewed ? "#f2cf8a" : undefined },
    { n: String(cur.reverts), label: "откатов", color: cur.reverts ? "var(--red)" : undefined },
  ];

  const done = await Promise.all(
    projects.map(async (p) => {
      return {
        ...p,
        tasks: p.tasks.map((t) => ({
          ...t,
          result: resultOf(t.hypothesis ? { stage: t.hypothesis.stage, until: t.hypothesis.until?.toISOString().slice(0, 10) } : undefined),
        })),
      };
    }),
  );
  const box = { background: "var(--surface)" };

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-[32px] font-bold tracking-tight">
          Разбор цикла
          {lastRetro && <span style={{ color: "var(--muted)", fontWeight: 400 }}> · {day(lastRetro.timestamp)}</span>}
        </h1>
        {next && (
          <span className="text-sm" style={{ color: "var(--muted)" }}>
            следующий — {when(next)}
          </span>
        )}
      </div>

      <figure className="flex flex-wrap items-center gap-2 text-sm">
        <figcaption style={{ color: "var(--muted)" }}>Как работает retro:</figcaption>
        {STEPS.map((s) => (
          <span key={s} className="flex items-center gap-2">
            <span className="rounded-lg px-3 py-1.5" style={box}>
              {s}
            </span>
            <span aria-hidden="true" style={{ color: "var(--muted)" }}>
              →
            </span>
          </span>
        ))}
        <span className="rounded-lg px-3 py-1.5" style={{ background: "#3a3322", color: "#f2cf8a" }}>
          <b>до 3 правок</b> → тебе
        </span>
        <span className="rounded-lg px-3 py-1.5" style={{ background: "#1f3a3e", color: "#9be6ef" }}>
          <b>1 настройка</b> → сама, с откатом
        </span>
      </figure>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="flex flex-col gap-1.5 rounded-xl p-4" style={box}>
            <span className="font-mono text-[28px] font-medium leading-none" style={{ color: t.color ?? "var(--text)" }}>
              {t.n}
            </span>
            <span className="text-[13px]" style={{ color: "#c9d0da" }}>
              {t.label}
            </span>
          </div>
        ))}
      </div>

      <section className="flex flex-col gap-3">
        <H2>Что сделано за цикл → к чему привело</H2>
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          {done.map((p) => (
            <article key={p.id} className="flex flex-col gap-1 rounded-2xl p-4" style={box}>
              <h3 className="mb-1 font-semibold">
                <Link href={`/projects/${p.id}`} className="hover:underline">
                  {p.name}
                </Link>
              </h3>
              {p.tasks.length === 0 && (
                <span className="text-sm" style={{ color: "var(--muted)" }}>
                  За неделю ничего не закрыто.
                </span>
              )}
              {p.tasks.slice(0, 8).map((t) => (
                <div key={t.id} className="flex items-baseline gap-3 py-1.5 text-sm" style={{ borderBottom: "1px solid var(--border)" }}>
                  <Link href={`/tasks/${t.id}`} className="min-w-0 flex-1 truncate hover:underline">
                    {t.title} <span style={{ color: "var(--muted)" }}>· #{t.number}</span>
                  </Link>
                  {t.hypothesis ? (
                    <Link href={`/hypotheses/${t.hypothesis.id}`} className="shrink-0 whitespace-nowrap text-[13px] hover:underline" style={{ color: t.result.color }} title={t.hypothesis.name ?? t.hypothesis.bet}>
                      {t.result.text}
                    </Link>
                  ) : (
                    <span className="shrink-0 whitespace-nowrap text-[13px]" style={{ color: t.result.color }}>
                      {t.result.text}
                    </span>
                  )}
                </div>
              ))}
              {p.tasks.length > 8 && (
                <span className="pt-1 text-xs" style={{ color: "var(--muted)" }}>
                  и ещё {p.tasks.length - 8}
                </span>
              )}
            </article>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <section className="flex flex-col gap-2">
          <H2>Что повторялось</H2>
          {rep.length === 0 && (
            <span className="text-sm" style={{ color: "var(--muted)" }}>
              Повторов нет.
            </span>
          )}
          {rep.map((r) => (
            <div key={r.t} className="flex items-center gap-3 rounded-[10px] px-3.5 py-2.5" style={box}>
              <span className="w-9 font-mono font-semibold" style={{ color: "#f2cf8a" }}>
                ×{r.n}
              </span>
              <span className="min-w-0 flex-1">{r.t}</span>
              <span className="font-mono text-[13px]" style={{ color: "var(--muted)" }}>
                {r.refs}
              </span>
            </div>
          ))}
        </section>

        <section className="flex flex-col gap-2">
          <H2>Правки правил</H2>
          {pending.map((t) => (
            <TodayRow
              key={t.id}
              item={{
                id: t.id,
                number: t.number,
                repoUrl: t.project.repoUrl,
                project: t.project.name,
                kind: "gate",
                question: t.ask ?? t.title,
                label: "Правила системы",
                action: "yesno",
                icon: RULE_ICON,
              }}
            />
          ))}
          {past.map((t) => (
            <Link key={t.id} href={`/tasks/${t.id}`} className="flex items-center gap-3 rounded-[10px] px-3.5 py-2.5 hover:brightness-110" style={box}>
              <span className="font-mono text-[13px]" style={{ color: "var(--muted)" }}>
                #{t.number}
              </span>
              <span className="min-w-0 flex-1 truncate">{t.title}</span>
              <span className="whitespace-nowrap text-[13px]" style={{ color: t.status === "closed" ? "#9be3b9" : "var(--accent)" }}>
                {t.status === "closed" ? `закрыто${t.closedAt ? ` · ${day(t.closedAt)}` : ""}` : "в работе"}
              </span>
            </Link>
          ))}
          {done.flatMap((p) => p.tuningChanges.map((c) => <TuningRow key={c.id} projectId={p.id} change={c} project={p.name} />))}
          {pending.length + past.length === 0 && (
            <span className="text-sm" style={{ color: "var(--muted)" }}>
              Правок пока не было.
            </span>
          )}
          {next && (
            <span className="text-[13px]" style={{ color: "var(--muted)" }}>
              Новые правки появятся после разбора {day(next)} — с кнопками «Да» и «Нет».
            </span>
          )}
        </section>
      </div>
    </div>
  );
}
