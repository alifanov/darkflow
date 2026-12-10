import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { STATUS_LABEL_RU } from "@/lib/task-status";
import { Pill, when } from "@/components/Filters";
import { KIND_RU, KIND_TONE, AREA_RU, OBS_STATUS_RU } from "@/lib/observations";
import { Markdown } from "@/components/Markdown";

export const dynamic = "force-dynamic";

// Imported notes are a raw markdown-table row ("| H-035 | text | … |"): one cell per paragraph.
function noteMd(note: string) {
  const t = note.trim();
  if (!t.startsWith("|")) return note;
  return t.replace(/^\|\s*|\s*\|$/g, "").split(/\s+\|\s+/).join("\n\n");
}

export default async function ObservationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const o = await prisma.observation.findUnique({
    where: { id },
    include: {
      project: { select: { name: true } },
      task: { select: { id: true, number: true, title: true, status: true } },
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

      {(o.task || o.hypothesis) && (
        <div className="flex flex-col gap-1.5 text-sm">
          {o.task && (
            <Link href={`/tasks/${o.task.id}`} style={{ color: "var(--accent)" }}>
              → задача #{o.task.number} {o.task.title} ({STATUS_LABEL_RU[o.task.status] ?? o.task.status})
            </Link>
          )}
          {o.hypothesis && (
            <Link href={`/hypotheses/${o.hypothesis.id}`} style={{ color: "var(--accent)" }}>
              → гипотеза {o.hypothesis.key} {o.hypothesis.name ?? o.hypothesis.bet}
            </Link>
          )}
        </div>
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
                  <Markdown>{noteMd(s.note)}</Markdown>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
