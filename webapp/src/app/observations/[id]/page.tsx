import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { STATUS_LABEL_RU } from "@/lib/task-status";
import { Pill, when } from "@/components/Filters";
import { KIND_RU, KIND_TONE, AREA_RU, OBS_STATUS_RU } from "@/lib/observations";
import { Markdown } from "@/components/Markdown";
import { ObservationActions } from "@/components/ObservationActions";

export const dynamic = "force-dynamic";

export default async function ObservationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const o = await prisma.observation.findUnique({
    where: { id },
    include: {
      project: { select: { name: true, repoUrl: true } },
      tasks: { orderBy: { number: "desc" }, select: { id: true, number: true, title: true, status: true } },
      hypothesis: { select: { id: true, key: true, name: true, bet: true } },
      sightings: { orderBy: { at: "desc" } },
    },
  });
  if (!o) notFound();

  return (
    <div className="flex min-w-0 flex-col gap-6 [overflow-wrap:anywhere]">
      <Link href={`/observations?project=${o.projectId}`} className="text-sm" style={{ color: "var(--accent)" }}>
        ‹ Наблюдения · {o.project.name}
      </Link>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone={KIND_TONE[o.kind]}>{KIND_RU[o.kind] ?? o.kind}</Pill>
          {o.area && <Pill>{AREA_RU[o.area] ?? o.area}</Pill>}
          <Pill tone={o.status === "open" ? "amber" : "grey"}>{OBS_STATUS_RU[o.status] ?? o.status}</Pill>
          <span className="font-mono text-xs" style={{ color: "var(--muted)" }}>
            {o.key}
          </span>
        </div>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight">{o.title}</h1>
        <span className="text-sm" style={{ color: "var(--muted)" }}>
          впервые {when(o.createdAt)} · последний раз {when(o.lastSeen)} · видели {o.sightings.length}×
        </span>
      </div>

      {(o.tasks.length > 0 || o.hypothesis) && (
        <div className="flex flex-col gap-1.5 text-sm">
          {o.tasks.map((t) => (
            <Link key={t.id} href={`/tasks/${t.id}`} style={{ color: "var(--accent)" }}>
              → задача #{t.number} {t.title} ({STATUS_LABEL_RU[t.status] ?? t.status})
            </Link>
          ))}
          {o.hypothesis && (
            <Link href={`/hypotheses/${o.hypothesis.id}`} style={{ color: "var(--accent)" }}>
              → гипотеза {o.hypothesis.key} {o.hypothesis.name ?? o.hypothesis.bet}
            </Link>
          )}
        </div>
      )}

      {o.status !== "dismissed" && (
        <ObservationActions repoUrl={o.project.repoUrl} obsKey={o.key} title={o.title} note={o.sightings[0]?.note ?? null} hasHypothesis={!!o.hypothesis} />
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "#bcc3ce" }}>
          Когда видели
        </h2>
        <ul className="flex flex-col gap-4 text-sm">
          {o.sightings.map((s) => (
            <li key={s.id} className="flex flex-col gap-1">
              <span className="text-xs" style={{ color: "var(--muted)" }}>
                {when(s.at)} · {s.source}
              </span>
              {s.note && (
                <div className="min-w-0 leading-relaxed" style={{ color: "var(--text)" }}>
                  <Markdown>{s.note}</Markdown>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
