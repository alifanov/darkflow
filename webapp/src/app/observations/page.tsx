import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AREAS, KINDS, KIND_RU, KIND_TONE, AREA_RU, OBS_STATUSES, OBS_STATUS_RU as STATUS_RU } from "@/lib/observations";
import { FilterRow, Pill, when } from "@/components/Filters";

export const dynamic = "force-dynamic";

const LIMIT = 300;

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
        tasks: { orderBy: { number: "desc" }, select: { id: true, number: true } },
        hypothesis: { select: { id: true, key: true } },
        _count: { select: { sightings: true } },
      },
    }),
    prisma.observation.count({ where }),
  ]);

  return (
    <div className="flex flex-col gap-5">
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
          // ponytail: stretched-link row (as in /tasks) — the title covers the row, pill links sit above it.
          <div
            key={o.id}
            className="relative flex items-center gap-3 rounded-[10px] px-3.5 py-2.5 hover:brightness-110"
            style={{ background: "var(--surface)", color: "var(--text)" }}
          >
            {!params.project && (
              <span className="w-28 shrink-0 truncate text-sm" style={{ color: "var(--muted)" }}>
                {o.project.name}
              </span>
            )}
            <Pill tone={KIND_TONE[o.kind]}>{KIND_RU[o.kind] ?? o.kind}</Pill>
            {o.area && <Pill>{AREA_RU[o.area] ?? o.area}</Pill>}
            <Link href={`/observations/${o.id}`} className="min-w-0 flex-1 truncate after:absolute after:inset-0" style={{ color: "var(--text)" }}>
              {o.title}
            </Link>
            <span className="font-mono text-xs" style={{ color: "var(--muted)" }} title="Сколько раз видели">
              {o._count.sightings}×
            </span>
            {o.tasks.map((t) => (
              <Link key={t.id} href={`/tasks/${t.id}`} className="relative z-10" title="Задача">
                <Pill tone="cyan">#{t.number}</Pill>
              </Link>
            ))}
            {o.hypothesis && (
              <Link href={`/hypotheses/${o.hypothesis.id}`} className="relative z-10" title="Гипотеза">
                <Pill tone="cyan">{o.hypothesis.key}</Pill>
              </Link>
            )}
            <Pill tone={o.status === "open" ? "amber" : "grey"}>{STATUS_RU[o.status] ?? o.status}</Pill>
            <span className="w-16 shrink-0 text-right text-xs" style={{ color: "var(--muted)" }}>
              {when(o.lastSeen)}
            </span>
          </div>
        ))}
        {items.length === 0 && <p style={{ color: "var(--muted)" }}>Наблюдений нет.</p>}
      </div>
    </div>
  );
}
