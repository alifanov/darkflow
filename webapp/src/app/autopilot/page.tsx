import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { AutopilotMode, DoneActions } from "@/components/AutopilotControls";
import { GlobalPauseButton } from "@/components/GlobalPauseButton";

export const dynamic = "force-dynamic";

function H2({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "var(--muted)" }}>
      <span className="inline-block h-2 w-2 rounded-sm" style={{ background: "var(--accent)" }} />
      {children}
    </h2>
  );
}

// «Автопилот»: how much each project may do on its own, and what it did without the owner.
export default async function AutopilotPage() {
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const [settings, projects, done] = await Promise.all([
    prisma.settings.findUnique({ where: { id: "global" }, select: { paused: true } }),
    prisma.project.findMany({
      orderBy: [{ active: "desc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        active: true,
        autoApproveWeekly: true,
        // Same count as the weekly cap in POST /api/tasks.
        _count: { select: { issues: { where: { autoApproved: true, priority: { not: "critical" }, createdAt: { gte: weekAgo } } } } },
      },
    }),
    prisma.issue.findMany({
      where: { autoApproved: true, status: "closed", closedAt: { gte: weekAgo } },
      orderBy: { closedAt: "desc" },
      select: { id: true, number: true, title: true, disputed: true, project: { select: { name: true } } },
    }),
  ]);
  const active = projects.filter((p) => p.active);
  const paused = projects.filter((p) => !p.active);

  const row = (p: (typeof projects)[number]) => {
    const mode = !p.active ? "pause" : p.autoApproveWeekly === 0 ? "ask" : "gates";
    return (
      <div key={p.id} className="flex flex-wrap items-center gap-3 rounded-xl px-4 py-3" style={{ background: "var(--surface)" }}>
        <Link href={`/projects/${p.id}?tab=settings`} className="min-w-[140px] flex-1 font-medium hover:underline">
          {p.name}
        </Link>
        {mode === "gates" && (
          <span className="text-xs" style={{ color: "var(--muted)" }}>
            сам одобрил {p._count.issues} из {p.autoApproveWeekly} за неделю
          </span>
        )}
        <AutopilotMode projectId={p.id} mode={mode} cap={p.autoApproveWeekly} />
      </div>
    );
  };

  return (
    <div className="flex max-w-4xl flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[32px] font-bold tracking-tight">Автопилот</h1>
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            «Только гейты» — агент делает сам всё, кроме решений про деньги, слова от твоего имени, данные, юридическое, правила
            системы и направление. Инциденты чинит сразу в любом режиме, кроме паузы.
          </p>
        </div>
        <GlobalPauseButton paused={settings?.paused ?? false} />
      </div>

      <section className="flex flex-col gap-2">
        <H2>Проекты · {active.length}</H2>
        {active.map(row)}
        {paused.length > 0 && (
          <details>
            <summary className="cursor-pointer py-2 text-sm" style={{ color: "var(--muted)" }}>
              На паузе · {paused.length}
            </summary>
            <div className="flex flex-col gap-2">{paused.map(row)}</div>
          </details>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <H2>Сделано без тебя за неделю · {done.length}</H2>
        {done.length === 0 && (
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            За неделю агент ничего не довёл сам.
          </p>
        )}
        {done.map((t) => (
          <div key={t.id} className="flex items-center gap-3 rounded-lg px-4 py-2.5 text-sm" style={{ background: "var(--surface)" }}>
            <Link href={`/tasks/${t.id}`} className="min-w-0 flex-1 truncate hover:underline">
              <span className="font-mono" style={{ color: "var(--muted)" }}>
                #{t.number}
              </span>{" "}
              {t.title}
            </Link>
            <span className="shrink-0 text-xs" style={{ color: "var(--muted)" }}>
              {t.project.name}
            </span>
            <DoneActions issueId={t.id} disputed={t.disputed} />
          </div>
        ))}
      </section>
    </div>
  );
}
