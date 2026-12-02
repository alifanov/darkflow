import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getLatestDarkflowVersion } from "@/lib/darkflow-version";
import { AutoRefresh } from "@/components/AutoRefresh";
import { GlobalPauseButton } from "@/components/GlobalPauseButton";
import { SidebarNav } from "@/components/SidebarNav";

// What waits on the owner: a proposal to decide or a task an agent got stuck on.
const WAITING = ["proposed", "needs-human"];

// The app's only navigation. Server-rendered so the counters and the worker's
// liveness are fresh on every page; AutoRefresh keeps an idle tab current.
export async function Sidebar() {
  const [settings, projects, pausedCount] = await Promise.all([
    prisma.settings.findUnique({ where: { id: "global" } }),
    prisma.project.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, _count: { select: { issues: { where: { status: { in: WAITING } } } } } },
    }),
    prisma.project.count({ where: { active: false } }),
  ]);
  const latest = getLatestDarkflowVersion();
  const waiting = projects.reduce((n, p) => n + p._count.issues, 0);

  const lastSeen = settings?.workerLastSeen ? new Date(settings.workerLastSeen).getTime() : null;
  // A tick is 120s: 300s = two missed ticks before the worker reads as offline.
  const alive = lastSeen != null && Date.now() - lastSeen < 300 * 1000;
  const version = settings?.workerVersion ?? null;
  const outdated = version != null && version !== latest;

  return (
    <aside
      className="flex flex-col gap-6 px-3 py-5 md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 w-full"
      style={{ background: "var(--nav)", borderRight: "1px solid var(--border)" }}
    >
      <AutoRefresh />
      <Link href="/" className="px-2.5 text-lg font-bold tracking-tight" style={{ color: "var(--text)" }}>
        Dark Flow
      </Link>

      <SidebarNav
        items={[
          { href: "/", label: "Сегодня", count: waiting, amber: true },
          { href: "/projects", label: "Проекты" },
          { href: "/week", label: "Неделя" },
          { href: "/retro", label: "Разбор цикла" },
          { href: "/autopilot", label: "Автопилот" },
          { href: "/activity", label: "Активность" },
        ]}
        projects={projects.map((p) => ({ href: `/projects/${p.id}`, label: p.name, count: p._count.issues }))}
        pausedCount={pausedCount}
      />

      <div className="mt-auto flex flex-col gap-2.5 px-2.5 pt-4 text-sm" style={{ borderTop: "1px solid var(--border)", color: "var(--muted)" }}>
        <span className="flex items-center gap-2">
          <span
            className={alive && settings?.workerRoutine ? "worker-dot-running" : undefined}
            style={{ width: 8, height: 8, borderRadius: 4, background: alive ? "var(--green)" : "var(--muted)", display: "inline-block" }}
          />
          <span style={{ color: alive ? "var(--text)" : "var(--muted)" }}>
            {!alive ? "Воркер не отвечает" : settings?.workerRoutine ? `Работает: ${settings.workerRoutine}` : "Воркер на связи"}
          </span>
          <span
            className="ml-auto font-mono text-xs"
            style={{ color: outdated ? "var(--yellow)" : "var(--muted)" }}
            title={outdated ? `Воркер на v${version}, последняя v${latest}. Запусти install.sh --self-update.` : undefined}
          >
            {version ? `${version}${outdated ? " ⚠" : ""}` : "—"}
          </span>
        </span>
        <GlobalPauseButton paused={settings?.paused ?? false} />
      </div>
    </aside>
  );
}
