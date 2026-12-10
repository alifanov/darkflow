import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { STAGES, STAGE_RU, STAGE_TONE } from "@/lib/hypotheses";
import { FilterRow, Pill, when } from "@/components/Filters";

export const dynamic = "force-dynamic";

export default async function HypothesesPage({ searchParams }: { searchParams: Promise<{ project?: string; stage?: string }> }) {
  const params = await searchParams;
  const where: Prisma.HypothesisWhereInput = {};
  if (params.project) where.projectId = params.project;
  if (params.stage) where.stage = params.stage;

  const [projects, items] = await Promise.all([
    prisma.project.findMany({ where: { OR: [{ active: true }, { id: params.project ?? "" }] }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.hypothesis.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        project: { select: { name: true } },
        _count: { select: { tasks: true, observations: true } },
      },
    }),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-[32px] font-bold tracking-tight">Гипотезы</h1>
      <p className="text-sm" style={{ color: "var(--muted)" }}>
        Ставка: меняем X — метрика Y сдвигается за окно. Стадии: проверяем → измеряем → вердикт. Задачи — шаги ставки.
      </p>

      <div className="flex flex-col gap-2">
        <FilterRow path="/hypotheses" params={params} name="project" label="Проект" options={projects.map((p) => ({ value: p.id, label: p.name }))} />
        <FilterRow path="/hypotheses" params={params} name="stage" label="Стадия" options={STAGES.map((s) => ({ value: s, label: STAGE_RU[s] }))} />
      </div>

      <span className="text-sm" style={{ color: "var(--muted)" }}>
        {items.length} шт.
      </span>

      <div className="flex flex-col gap-1.5">
        {items.map((h) => (
          <Link
            key={h.id}
            href={`/hypotheses/${h.id}`}
            className="flex items-center gap-3 rounded-[10px] px-3.5 py-2.5 hover:brightness-110"
            style={{ background: "var(--surface)", color: "var(--text)" }}
          >
            {!params.project && (
              <span className="w-28 shrink-0 truncate text-sm" style={{ color: "var(--muted)" }}>
                {h.project.name}
              </span>
            )}
            <span className="w-32 shrink-0 truncate font-mono text-sm" style={{ color: "var(--muted)" }} title={h.key}>
              {h.key}
            </span>
            <span className="min-w-0 flex-1 truncate">{h.name ?? h.bet}</span>
            {h._count.tasks > 0 && <Pill>задач {h._count.tasks}</Pill>}
            {h._count.observations > 0 && <Pill>набл. {h._count.observations}</Pill>}
            <Pill tone={STAGE_TONE[h.stage] ?? "grey"}>{STAGE_RU[h.stage] ?? h.stage}</Pill>
            <span className="w-16 shrink-0 text-right text-xs" style={{ color: "var(--muted)" }}>
              {when(h.until ?? h.closedAt)}
            </span>
          </Link>
        ))}
        {items.length === 0 && <p style={{ color: "var(--muted)" }}>Гипотез нет.</p>}
      </div>
    </div>
  );
}
