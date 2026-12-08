import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { STAGES } from "@/lib/hypotheses";
import { STATUS_LABEL_RU } from "@/lib/task-status";
import { FilterRow, Pill, when } from "@/components/Filters";

export const dynamic = "force-dynamic";

const STAGE_RU: Record<string, string> = { testing: "проверяем", measuring: "измеряем", confirmed: "подтверждена", refuted: "опровергнута", abandoned: "брошена" };
const STAGE_TONE: Record<string, "cyan" | "amber" | "green" | "red" | "grey"> = { testing: "cyan", measuring: "amber", confirmed: "green", refuted: "red", abandoned: "grey" };

function Field({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="flex gap-3">
      <span className="w-28 shrink-0">{label}</span>
      <span className="min-w-0 flex-1 whitespace-pre-wrap" style={{ color: "var(--text)" }}>
        {value}
      </span>
    </div>
  );
}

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
        tasks: { orderBy: { number: "asc" }, select: { id: true, number: true, title: true, status: true } },
        observations: { select: { id: true, title: true } },
      },
    }),
  ]);

  return (
    <div className="flex max-w-5xl flex-col gap-5">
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
          <details key={h.id} className="rounded-[10px]" style={{ background: "var(--surface)" }}>
            <summary className="flex cursor-pointer items-center gap-3 px-3.5 py-2.5">
              {!params.project && (
                <span className="w-28 shrink-0 truncate text-sm" style={{ color: "var(--muted)" }}>
                  {h.project.name}
                </span>
              )}
              <span className="w-20 shrink-0 truncate font-mono text-sm" style={{ color: "var(--muted)" }}>
                {h.key}
              </span>
              <span className="min-w-0 flex-1 truncate">{h.name ?? h.bet}</span>
              {h.tasks.length > 0 && <Pill>задач {h.tasks.length}</Pill>}
              {h.observations.length > 0 && <Pill>набл. {h.observations.length}</Pill>}
              <Pill tone={STAGE_TONE[h.stage] ?? "grey"}>{STAGE_RU[h.stage] ?? h.stage}</Pill>
              <span className="w-16 shrink-0 text-right text-xs" style={{ color: "var(--muted)" }}>
                {when(h.until ?? h.closedAt)}
              </span>
            </summary>
            <div className="flex flex-col gap-1.5 px-3.5 pb-3 text-sm" style={{ color: "var(--muted)" }}>
              <Field label="Ставка" value={h.bet} />
              <Field label="Метрика" value={h.metric} />
              <Field label="База" value={h.baseline} />
              <Field label="Метод" value={h.method} />
              <Field label="Поверхность" value={h.surface} />
              <Field label="Вердикт даёт" value={h.ownerAudit} />
              <Field label="Мин. данных" value={h.minData} />
              <Field label="Откуда" value={h.source} />
              <Field label="Откат" value={h.rollback} />
              <Field label="До → после" value={h.before || h.after ? `${h.before ?? "?"} → ${h.after ?? "?"}` : null} />
              <Field label="Заметки" value={h.notes} />
              {h.tasks.map((t) => (
                <Link key={t.id} href={`/tasks/${t.id}`} style={{ color: "var(--accent)" }}>
                  → #{t.number} {t.title} ({STATUS_LABEL_RU[t.status] ?? t.status})
                </Link>
              ))}
              {h.observations.length > 0 && (
                <Link href={`/observations?project=${h.projectId}`} style={{ color: "var(--accent)" }}>
                  → наблюдения: {h.observations.map((o) => o.title).join("; ")}
                </Link>
              )}
            </div>
          </details>
        ))}
        {items.length === 0 && <p style={{ color: "var(--muted)" }}>Гипотез нет.</p>}
      </div>
    </div>
  );
}
