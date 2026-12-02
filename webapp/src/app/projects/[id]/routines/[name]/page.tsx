import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ALL_ROUTINES, ROUTINE_LABEL_RU, effectiveRoutines } from "@/lib/routines";
import { nextRun, untilRu } from "@/lib/cron-next";
import { RoutineEditor } from "@/components/RoutineEditor";

export const dynamic = "force-dynamic";

// The modules a project keeps after this routine is switched on / off: a module stays active
// while any of its routines is enabled.
function modulesWith(routines: { name: string; enabled: boolean }[], name: string, enabled: boolean): string[] {
  const mods = new Set<string>();
  for (const r of routines) {
    const def = ALL_ROUTINES.find((d) => d.name === r.name);
    if (def?.module && (r.name === name ? enabled : r.enabled)) mods.add(def.module);
  }
  return [...mods];
}

export default async function RoutinePage({ params }: { params: Promise<{ id: string; name: string }> }) {
  const { id, name } = await params;
  const def = ALL_ROUTINES.find((r) => r.name === name);
  const project = await prisma.project.findUnique({
    where: { id },
    select: { id: true, name: true, modules: true, routineConfigs: true },
  });
  if (!project || !def) notFound();

  const all = effectiveRoutines(project.modules, project.routineConfigs);
  const r = all.find((x) => x.name === name)!;
  const logs = await prisma.routineLog.findMany({
    where: { projectId: id, routine: name },
    orderBy: { timestamp: "desc" },
    take: 6,
    select: { id: true, summary: true, costUsd: true, timestamp: true },
  });

  const upcoming: Date[] = [];
  for (let from = new Date(); upcoming.length < 3; ) {
    const n = nextRun(r.cron, from);
    if (!n) break;
    upcoming.push(n);
    from = n;
  }
  const hm = (d: Date) =>
    d.toLocaleString("ru-RU", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <Link href={`/projects/${id}?tab=routines`} className="text-sm" style={{ color: "var(--muted)" }}>
        ← {project.name} · рутины
      </Link>
      <div className="flex flex-col gap-1.5">
        <h1 className="font-mono text-[32px] font-semibold tracking-tight">{name}</h1>
        <p style={{ color: "var(--muted)" }}>{ROUTINE_LABEL_RU[name] ?? def.label}</p>
      </div>

      <RoutineEditor
        projectId={id}
        name={name}
        initial={{ cron: r.cron, engine: r.engine, model: r.model, enabled: r.enabled }}
        modulesIfEnabled={modulesWith(all, name, true)}
        modulesIfDisabled={modulesWith(all, name, false)}
      />

      {r.enabled && upcoming.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm" style={{ color: "var(--muted)" }}>
          Следующие запуски:
          {upcoming.map((d, i) => (
            <span key={i} className="rounded-md px-2 py-0.5 font-mono" style={{ background: "var(--surface)", color: i === 0 ? "var(--accent)" : "var(--text)" }}>
              {hm(d)}
            </span>
          ))}
          <span>· {untilRu(upcoming[0])}</span>
        </div>
      )}

      <section className="flex flex-col gap-1.5">
        <h2 className="mb-1.5 flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "var(--muted)" }}>
          <span className="inline-block h-2 w-2 rounded-sm" style={{ background: "var(--accent)" }} />
          Последние запуски
        </h2>
        {logs.length === 0 && <span className="text-sm" style={{ color: "var(--muted)" }}>Запусков ещё не было.</span>}
        {logs.map((l) => (
          <div key={l.id} className="flex items-center gap-3.5 rounded-lg px-4 py-2.5 text-sm" style={{ background: "var(--surface)" }}>
            <span className="w-44 shrink-0 whitespace-nowrap font-mono text-[13px]" style={{ color: "var(--muted)" }}>
              {hm(l.timestamp)}
            </span>
            <span className="min-w-0 flex-1 truncate" style={{ color: l.summary.includes("exit:") ? "var(--red)" : "var(--text)" }}>
              {l.summary}
            </span>
            {l.costUsd ? <span className="font-mono text-[13px]" style={{ color: "var(--muted)" }}>${l.costUsd.toFixed(2)}</span> : null}
          </div>
        ))}
      </section>
    </div>
  );
}
