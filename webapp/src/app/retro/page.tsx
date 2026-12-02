import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { readHypotheses, type Hypothesis } from "@/lib/project-docs";
import { TodayRow } from "@/components/TodayRow";

export const dynamic = "force-dynamic";

const STEPS = ["Запуски и задачи недели", "Цифры цикла", "Повторы ошибок", "До 3 правок правил — тебе", "1 настройка в границах — сам"];
const STAGE_RU: Record<string, { label: string; color: string }> = {
  tracking: { label: "наблюдаем", color: "var(--muted)" },
  testing: { label: "тестируем", color: "var(--accent)" },
  measuring: { label: "замеряем", color: "var(--accent)" },
  confirmed: { label: "подтвердилась", color: "var(--green)" },
  refuted: { label: "не подтвердилась", color: "var(--red)" },
  abandoned: { label: "брошена", color: "var(--muted)" },
};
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
  // Worker heartbeats ("skipped fix-issues — no approved tasks") are not runs.
  const active = { project: { active: true }, NOT: { summary: { startsWith: "skipped" } } };
  const [runs, errors, cost, shipped] = await Promise.all([
    // Agent runs = runs that cost tokens (same rule as «Активность»); shell checks are free.
    prisma.routineLog.count({ where: { ...active, timestamp: span, costUsd: { gt: 0 } } }),
    prisma.routineLog.count({ where: { ...active, timestamp: span, summary: { contains: "exit:" } } }),
    prisma.routineLog.aggregate({ where: { ...active, timestamp: span }, _sum: { costUsd: true } }),
    prisma.issue.count({ where: { project: { active: true }, status: "closed", closedAt: span } }),
  ]);
  const spent = cost._sum.costUsd ?? 0;
  return { runs, errors, shipped, perTask: shipped ? spent / shipped : null };
}

// «Разбор цикла»: how the loop itself did this week, what it shipped and what that led to,
// and the rule changes retro asks the owner to accept.
export default async function RetroPage() {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  const twoWeeksAgo = new Date(now.getTime() - 14 * 86_400_000);
  const [cur, prev, stuck, proposals, projects] = await Promise.all([
    loopNumbers(weekAgo, now),
    loopNumbers(twoWeeksAgo, weekAgo),
    prisma.issue.count({ where: { project: { active: true }, status: "needs-human" } }),
    prisma.issue.findMany({
      where: { project: { active: true }, source: "retro", status: "proposed" },
      orderBy: { number: "desc" },
      select: { id: true, number: true, title: true, ask: true, project: { select: { name: true, repoUrl: true } } },
    }),
    prisma.project.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        localPath: true,
        issues: {
          where: { status: "closed", closedAt: { gte: weekAgo } },
          orderBy: { closedAt: "desc" },
          select: { id: true, number: true, title: true, body: true },
        },
      },
    }),
  ]);

  const usd = (n: number | null) => (n == null ? "—" : `$${n.toFixed(2)}`);
  const metrics = [
    { label: "запусков агента", now: String(cur.runs), was: String(prev.runs) },
    { label: "с ошибкой", now: String(cur.errors), was: String(prev.errors), bad: cur.errors > prev.errors },
    { label: "выкачено задач", now: String(cur.shipped), was: String(prev.shipped) },
    { label: "агенты на задачу", now: usd(cur.perTask), was: usd(prev.perTask) },
    { label: "ждут человека сейчас", now: String(stuck), was: null, bad: stuck > 0 },
  ];

  const done = await Promise.all(
    projects.map(async (p) => {
      const hyp = await readHypotheses(p.localPath);
      const byId = new Map((hyp?.items ?? []).map((h) => [h.id, h] as [string, Hypothesis]));
      return {
        ...p,
        tasks: p.issues.map((t) => {
          const id = /Based on:[^\n]*?\b(H-\d+)/i.exec(t.body ?? "")?.[1];
          return { ...t, hyp: id ? { id, stage: byId.get(id)?.stage ?? null } : null };
        }),
      };
    }),
  );

  return (
    <div className="flex max-w-5xl flex-col gap-8">
      <h1 className="text-[32px] font-bold tracking-tight">Разбор цикла</h1>

      <section className="flex flex-col gap-3">
        <H2>Как работает retro — раз в неделю</H2>
        <ol className="flex flex-wrap items-center gap-2 text-sm">
          {STEPS.map((s, i) => (
            <li key={s} className="flex items-center gap-2">
              <span
                className="rounded-lg px-3 py-2"
                style={{ background: i >= 3 ? "#1f3a3e" : "var(--surface)", color: i >= 3 ? "var(--accent)" : "var(--text)" }}
              >
                {s}
              </span>
              {i < STEPS.length - 1 && (
                <span aria-hidden="true" style={{ color: "var(--muted)" }}>
                  →
                </span>
              )}
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col gap-3">
        <H2>Цифры цикла за 7 дней</H2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {metrics.map((m) => (
            <div key={m.label} className="flex flex-col gap-0.5 rounded-2xl px-4 py-3.5" style={{ background: "var(--surface)" }}>
              <span className="font-mono text-[26px] font-semibold" style={{ color: m.bad ? "var(--yellow)" : "var(--text)" }}>
                {m.now}
              </span>
              <span className="text-sm" style={{ color: "var(--muted)" }}>
                {m.label}
              </span>
              {m.was != null && (
                <span className="text-xs" style={{ color: "var(--muted)" }}>
                  неделей раньше {m.was}
                </span>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <H2>Правки правил от retro — решаешь ты</H2>
        {proposals.length === 0 && (
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            Предложений нет.
          </p>
        )}
        {proposals.map((t) => (
          <TodayRow
            key={t.id}
            item={{
              id: t.id,
              number: t.number,
              repoUrl: t.project.repoUrl,
              project: t.project.name,
              kind: "gate",
              question: t.ask ?? t.title,
              chip: "правила системы",
              icon: RULE_ICON,
            }}
          />
        ))}
      </section>

      <section className="flex flex-col gap-4">
        <H2>Что сделано → к чему привело</H2>
        {done.map((p) => (
          <div key={p.id} className="flex flex-col gap-1.5">
            <Link href={`/projects/${p.id}`} className="text-sm font-semibold hover:underline">
              {p.name}{" "}
              <span className="font-normal" style={{ color: "var(--muted)" }}>
                · {p.tasks.length}
              </span>
            </Link>
            {p.tasks.length === 0 && (
              <span className="text-sm" style={{ color: "var(--muted)" }}>
                За неделю ничего не закрыто.
              </span>
            )}
            {p.tasks.map((t) => {
              const st = t.hyp?.stage ? STAGE_RU[t.hyp.stage] : null;
              return (
                <div key={t.id} className="flex items-center gap-3 rounded-lg px-4 py-2.5 text-sm" style={{ background: "var(--surface)" }}>
                  <Link href={`/tasks/${t.id}`} className="min-w-0 flex-1 truncate hover:underline">
                    <span className="font-mono" style={{ color: "var(--muted)" }}>
                      #{t.number}
                    </span>{" "}
                    {t.title}
                  </Link>
                  <span aria-hidden="true" style={{ color: "var(--muted)" }}>
                    →
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-xs" style={{ color: st?.color ?? "var(--muted)" }}>
                    {t.hyp ? `${t.hyp.id} ${st?.label ?? ""}` : "без гипотезы"}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
      </section>
    </div>
  );
}
