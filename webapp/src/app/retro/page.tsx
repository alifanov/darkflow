import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { TodayRow } from "@/components/TodayRow";
import { TuningRow } from "@/components/TuningRevertButton";
import { Markdown } from "@/components/Markdown";
import { effectiveRoutines } from "@/lib/routines";
import { nextRun } from "@/lib/cron-next";

export const dynamic = "force-dynamic";

const day = (d: Date | string) => new Date(d).toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
const when = (d: Date) => d.toLocaleString("ru-RU", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const RULE_ICON = "M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z";

function stateOf(t: { status: string; resolution: string | null }): { text: string; color: string } {
  if (t.status === "proposed") return { text: "ждёт тебя", color: "#f2cf8a" };
  if (t.status !== "closed") return { text: "в работе", color: "var(--accent)" };
  if (t.resolution === "done") return { text: "внедрено", color: "#9be3b9" };
  return { text: "отклонено", color: "var(--muted)" };
}

function H2({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "var(--muted)" }}>
      <span className="inline-block h-2 w-2 rounded-sm" style={{ background: "var(--accent)" }} />
      {children}
    </h2>
  );
}

// «Ретро»: what the weekly retro proposes to improve in the loop — each proposal with its
// «what to change / cases / metric» body, grouped by retro date. Pending ones are answered here.
export default async function RetroPage() {
  const now = new Date();
  const since = new Date(now.getTime() - 56 * 86_400_000); // ponytail: last 8 weeks, add paging when it gets long
  const [proposals, projects] = await Promise.all([
    prisma.task.findMany({
      where: { project: { active: true }, source: "retro", createdAt: { gte: since } },
      orderBy: [{ createdAt: "desc" }, { number: "desc" }],
      select: {
        id: true,
        number: true,
        title: true,
        body: true,
        ask: true,
        status: true,
        resolution: true,
        createdAt: true,
        project: { select: { name: true, repoUrl: true } },
      },
    }),
    prisma.project.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        modules: true,
        routineConfigs: true,
        tuningChanges: {
          where: { at: { gte: since }, revertedAt: null, actor: { not: "owner" } },
          orderBy: { at: "desc" },
          select: { id: true, param: true, from: true, to: true, why: true },
        },
      },
    }),
  ]);

  const retroCron = projects.map((p) => effectiveRoutines(p.modules, p.routineConfigs).find((r) => r.name === "retro")).find((r) => r?.enabled)?.cron;
  const next = retroCron ? nextRun(retroCron) : null;
  const pending = proposals.filter((t) => t.status === "proposed");
  const weeks = new Map<string, typeof proposals>();
  for (const t of proposals) {
    const k = day(t.createdAt ?? now);
    weeks.set(k, [...(weeks.get(k) ?? []), t]);
  }
  const tuning = projects.flatMap((p) => p.tuningChanges.map((c) => ({ ...c, projectId: p.id, project: p.name })));
  const box = { background: "var(--surface)" };

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-[32px] font-bold tracking-tight">Ретро</h1>
        {next && (
          <span className="text-sm" style={{ color: "var(--muted)" }}>
            следующее — {when(next)}
          </span>
        )}
      </div>
      <p className="-mt-4 text-sm" style={{ color: "var(--muted)" }}>
        Раз в неделю система смотрит на свои сбои и повторы и предлагает, что поменять в правилах.
      </p>

      {pending.length > 0 && (
        <section className="flex flex-col gap-2">
          <H2>Ждут решения</H2>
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
        </section>
      )}

      {proposals.length === 0 && (
        <span className="text-sm" style={{ color: "var(--muted)" }}>
          Предложений пока не было.
        </span>
      )}
      {[...weeks].map(([date, list]) => (
        <section key={date} className="flex flex-col gap-2">
          <H2>Ретро {date}</H2>
          {list.map((t) => {
            const s = stateOf(t);
            return (
              <details key={t.id} className="group rounded-xl px-4 py-3" style={box}>
                <summary className="flex cursor-pointer list-none items-baseline gap-3">
                  <span className="text-[13px]" style={{ color: "var(--muted)" }}>
                    {t.project.name}
                  </span>
                  <span className="min-w-0 flex-1">{t.title.replace(/^Retro:\s*/i, "")}</span>
                  <span className="shrink-0 whitespace-nowrap text-[13px]" style={{ color: s.color }}>
                    {s.text}
                  </span>
                </summary>
                <div className="mt-3 text-sm leading-relaxed">
                  {t.body ? <Markdown>{t.body}</Markdown> : <span style={{ color: "var(--muted)" }}>Без описания.</span>}
                  <Link href={`/tasks/${t.id}`} className="mt-2 inline-block text-[13px] hover:underline" style={{ color: "var(--accent)" }}>
                    Задача #{t.number} →
                  </Link>
                </div>
              </details>
            );
          })}
        </section>
      ))}

      {tuning.length > 0 && (
        <section className="flex flex-col gap-2">
          <H2>Настройки, которые система поменяла сама</H2>
          {tuning.map((c) => (
            <TuningRow key={c.id} projectId={c.projectId} change={c} project={c.project} />
          ))}
        </section>
      )}
    </div>
  );
}
