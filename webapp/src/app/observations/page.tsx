import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AREAS, KINDS } from "@/lib/observations";
import { STATUS_LABEL_RU } from "@/lib/task-status";
import { FilterRow, Pill, when } from "@/components/Filters";

export const dynamic = "force-dynamic";

const LIMIT = 300;
const KIND_RU: Record<string, string> = { incident: "инцидент", defect: "дефект", signal: "сигнал" };
const KIND_TONE: Record<string, "red" | "amber" | "cyan"> = { incident: "red", defect: "amber", signal: "cyan" };
const AREA_RU: Record<string, string> = { product: "продукт", tech: "техника" };
const OBS_STATUSES = ["open", "promoted", "dismissed"] as const;
const STATUS_RU: Record<string, string> = { open: "открыто", promoted: "в работе", dismissed: "отклонено" };

export default async function ObservationsPage({ searchParams }: { searchParams: Promise<{ project?: string; kind?: string; area?: string; status?: string }> }) {
  const params = await searchParams;
  const where: Prisma.ObservationWhereInput = {};
  if (params.project) where.projectId = params.project;
  if (params.kind) where.kind = params.kind;
  if (params.area) where.area = params.area === "none" ? null : params.area;
  if (params.status) where.status = params.status;

  const [projects, items, total] = await Promise.all([
    prisma.project.findMany({ where: { OR: [{ active: true }, { id: params.project ?? "" }] }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.observation.findMany({
      where,
      orderBy: { lastSeen: "desc" },
      take: LIMIT,
      include: {
        project: { select: { name: true } },
        task: { select: { id: true, number: true, status: true } },
        hypothesis: { select: { key: true, projectId: true } },
        sightings: { orderBy: { at: "desc" }, take: 10 },
        _count: { select: { sightings: true } },
      },
    }),
    prisma.observation.count({ where }),
  ]);

  return (
    <div className="flex max-w-5xl flex-col gap-5">
      <h1 className="text-[32px] font-bold tracking-tight">Наблюдения</h1>
      <p className="text-sm" style={{ color: "var(--muted)" }}>
        Что увидели рутины и почта. Инцидент и дефект сразу становятся задачей; сигнал — кандидат в гипотезу после 3 прогонов подряд или 2 источников.
      </p>

      <div className="flex flex-col gap-2">
        <FilterRow path="/observations" params={params} name="project" label="Проект" options={projects.map((p) => ({ value: p.id, label: p.name }))} />
        <FilterRow path="/observations" params={params} name="kind" label="Тип" options={KINDS.map((k) => ({ value: k, label: KIND_RU[k] }))} />
        <FilterRow path="/observations" params={params} name="area" label="Область" options={[...AREAS.map((a) => ({ value: a, label: AREA_RU[a] })), { value: "none", label: "не размечено" }]} />
        <FilterRow path="/observations" params={params} name="status" label="Статус" options={OBS_STATUSES.map((s) => ({ value: s, label: STATUS_RU[s] }))} />
      </div>

      <span className="text-sm" style={{ color: "var(--muted)" }}>
        {total > LIMIT ? `Показаны последние ${LIMIT} из ${total}` : `${total} шт.`}
      </span>

      <div className="flex flex-col gap-1.5">
        {items.map((o) => (
          <details key={o.id} className="rounded-[10px]" style={{ background: "var(--surface)" }}>
            <summary className="flex cursor-pointer items-center gap-3 px-3.5 py-2.5">
              {!params.project && (
                <span className="w-28 shrink-0 truncate text-sm" style={{ color: "var(--muted)" }}>
                  {o.project.name}
                </span>
              )}
              <Pill tone={KIND_TONE[o.kind]}>{KIND_RU[o.kind] ?? o.kind}</Pill>
              {o.area && <Pill>{AREA_RU[o.area] ?? o.area}</Pill>}
              <span className="min-w-0 flex-1 truncate">{o.title}</span>
              <span className="font-mono text-xs" style={{ color: "var(--muted)" }} title="Сколько раз видели">
                {o._count.sightings}×
              </span>
              {o.task && <Pill tone="cyan">#{o.task.number}</Pill>}
              {o.hypothesis && <Pill tone="cyan">{o.hypothesis.key}</Pill>}
              <Pill tone={o.status === "open" ? "amber" : "grey"}>{STATUS_RU[o.status] ?? o.status}</Pill>
              <span className="w-16 shrink-0 text-right text-xs" style={{ color: "var(--muted)" }}>
                {when(o.lastSeen)}
              </span>
            </summary>
            <div className="flex flex-col gap-2 px-3.5 pb-3 text-sm" style={{ color: "var(--muted)" }}>
              <span className="font-mono text-xs">{o.key}</span>
              {o.task && (
                <Link href={`/tasks/${o.task.id}`} style={{ color: "var(--accent)" }}>
                  → задача #{o.task.number} ({STATUS_LABEL_RU[o.task.status] ?? o.task.status})
                </Link>
              )}
              {o.hypothesis && (
                <Link href={`/hypotheses?project=${o.hypothesis.projectId}`} style={{ color: "var(--accent)" }}>
                  → гипотеза {o.hypothesis.key}
                </Link>
              )}
              <ul className="flex flex-col gap-1">
                {o.sightings.map((s) => (
                  <li key={s.id} className="flex gap-3">
                    <span className="w-16 shrink-0">{when(s.at)}</span>
                    <span className="w-36 shrink-0 truncate">{s.source}</span>
                    <span className="min-w-0 flex-1 truncate" style={{ color: "var(--text)" }}>
                      {s.note ?? ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </details>
        ))}
        {items.length === 0 && <p style={{ color: "var(--muted)" }}>Наблюдений нет.</p>}
      </div>
    </div>
  );
}
