import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { AutopilotMode, CapStepper, DoneActions } from "@/components/AutopilotControls";
import { GATES } from "@/lib/gates";

export const dynamic = "force-dynamic";

const dayRu = (d: Date) => d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });

// «Автопилот · <проект>»: how much one project may do on its own, and what it did without the
// owner. Other projects are one click away in the switcher.
export default async function AutopilotPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const { project: wanted } = await searchParams;
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const projects = await prisma.project.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      active: true,
      autoApproveWeekly: true,
      // Same count as the weekly cap in POST /api/tasks.
      _count: { select: { issues: { where: { autoApproved: true, priority: { not: "critical" }, createdAt: { gte: weekAgo } } } } },
    },
  });
  const p = projects.find((x) => x.id === wanted) ?? projects.find((x) => x.active) ?? projects[0];
  if (!p) return <p style={{ color: "var(--muted)" }}>Проектов нет.</p>;

  const done = await prisma.issue.findMany({
    where: { projectId: p.id, autoApproved: true, status: "closed", closedAt: { gte: new Date(Date.now() - 30 * 86_400_000) } },
    orderBy: { closedAt: "desc" },
    take: 20,
    select: { id: true, number: true, title: true, disputed: true, closedAt: true },
  });
  const mode = !p.active ? "pause" : p.autoApproveWeekly === 0 ? "ask" : "gates";
  const others = projects.filter((x) => x.active && x.id !== p.id);

  return (
    <div className="flex max-w-3xl flex-col gap-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[32px] font-bold tracking-tight">
          Автопилот <span style={{ color: "var(--muted)", fontWeight: 400 }}>· {p.name}</span>
        </h1>
        <AutopilotMode projectId={p.id} mode={mode} cap={p.autoApproveWeekly} />
      </div>
      {others.length > 0 && (
        <nav aria-label="Проект" className="-mt-4 flex flex-wrap gap-x-3 gap-y-1 text-sm">
          {others.map((o) => (
            <Link key={o.id} href={`/autopilot?project=${o.id}`} style={{ color: "var(--accent)" }}>
              {o.name}
            </Link>
          ))}
        </nav>
      )}

      {mode === "gates" && <CapStepper key={p.id} projectId={p.id} cap={p.autoApproveWeekly} used={p._count.issues} />}

      <section className="flex flex-col gap-1.5">
        <h2 className="mb-1 flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "var(--muted)" }}>
          <span className="inline-block h-2 w-2 rounded-sm" style={{ background: "var(--accent)" }} />
          Сделано без тебя
        </h2>
        {done.length === 0 && (
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            За месяц агент ничего не довёл сам.
          </p>
        )}
        {done.map((t) => (
          <div key={t.id} className="flex items-center gap-3 rounded-[10px] py-1.5 pl-3.5 pr-1.5" style={{ background: "var(--surface)" }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--green)" strokeWidth={2.6} strokeLinecap="round" aria-hidden="true">
              <path d="M5 12l5 5 9-10" />
            </svg>
            <span className="w-14 shrink-0 font-mono text-[13px]" style={{ color: "var(--muted)" }}>
              {t.closedAt ? dayRu(t.closedAt) : ""}
            </span>
            <Link href={`/tasks/${t.id}`} className="min-w-0 flex-1 truncate hover:underline">
              {t.title}
            </Link>
            <DoneActions issueId={t.id} disputed={t.disputed} />
          </div>
        ))}
      </section>

      <p className="text-sm" style={{ color: "var(--muted)" }}>
        Всегда спрашивает тебя: {Object.values(GATES).join(", ").toLowerCase()}. Инциденты чинит сразу в любом режиме, кроме паузы.
      </p>
    </div>
  );
}
