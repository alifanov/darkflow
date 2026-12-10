import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { TASK_STATUSES, STATUS_LABEL_RU, RESOLUTION_LABEL_RU, PRIORITY_LABEL_RU, isTaskStatus } from "@/lib/task-status";
import { FilterRow, Pill, when } from "@/components/Filters";

export const dynamic = "force-dynamic";

const LIMIT = 300; // ponytail: no pagination, add it when a filter routinely hits the cap
const TONE: Record<string, "amber" | "cyan" | "green" | "grey"> = {
  "needs-human": "amber",
  approved: "cyan",
  "in-progress": "cyan",
  "in-review": "cyan",
  closed: "green",
};

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ project?: string; status?: string }> }) {
  const params = await searchParams;
  const where: Prisma.TaskWhereInput = {};
  if (params.project) where.projectId = params.project;
  if (params.status === "open") where.status = { not: "closed" };
  else if (params.status && isTaskStatus(params.status)) where.status = params.status;

  const [projects, tasks, total] = await Promise.all([
    prisma.project.findMany({ where: { OR: [{ active: true }, { id: params.project ?? "" }] }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.task.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: LIMIT,
      select: {
        id: true,
        number: true,
        title: true,
        status: true,
        resolution: true,
        priority: true,
        updatedAt: true,
        project: { select: { name: true } },
        hypothesis: { select: { id: true, key: true } },
        observations: { select: { id: true }, take: 1 },
        _count: { select: { observations: true } },
      },
    }),
    prisma.task.count({ where }),
  ]);
  const selected = projects.find((p) => p.id === params.project);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-baseline gap-x-4">
        <h1 className="text-[32px] font-bold tracking-tight">Задачи</h1>
        {selected && (
          <Link href={`/projects/${selected.id}?tab=routines`} className="text-sm" style={{ color: "var(--accent)" }}>
            {selected.name}: рутины, почта, настройки →
          </Link>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <FilterRow path="/tasks" params={params} name="project" label="Проект" options={projects.map((p) => ({ value: p.id, label: p.name }))} />
        <FilterRow
          path="/tasks"
          params={params}
          name="status"
          label="Статус"
          options={[{ value: "open", label: "открытые" }, ...TASK_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL_RU[s] }))]}
        />
      </div>

      <span className="text-sm" style={{ color: "var(--muted)" }}>
        {total > LIMIT ? `Показаны последние ${LIMIT} из ${total}` : `${total} шт.`}
      </span>

      <div className="flex flex-col gap-1.5">
        {tasks.map((t) => (
          // ponytail: stretched-link row — the title link covers the row, pill links sit above it (no nested <a>).
          <div
            key={t.id}
            className="relative flex items-center gap-3 rounded-[10px] px-3.5 py-2.5 hover:brightness-110"
            style={{ background: "var(--surface)", color: "var(--text)" }}
          >
            {!params.project && (
              <span className="w-28 shrink-0 truncate text-sm" style={{ color: "var(--muted)" }}>
                {t.project.name}
              </span>
            )}
            <span className="w-12 shrink-0 font-mono text-sm" style={{ color: "var(--muted)" }}>
              #{t.number}
            </span>
            <Link href={`/tasks/${t.id}`} className="min-w-0 flex-1 truncate after:absolute after:inset-0" style={{ color: "var(--text)" }}>
              {t.title}
            </Link>
            {t.hypothesis && (
              <Link href={`/hypotheses/${t.hypothesis.id}`} className="relative z-10">
                <Pill tone="cyan">{t.hypothesis.key}</Pill>
              </Link>
            )}
            {t.observations[0] && (
              <Link href={t._count.observations === 1 ? `/observations/${t.observations[0].id}` : `/tasks/${t.id}#links`} className="relative z-10">
                <Pill>набл. {t._count.observations}</Pill>
              </Link>
            )}
            {t.priority && t.priority !== "medium" && <Pill tone={t.priority === "critical" ? "red" : "grey"}>{PRIORITY_LABEL_RU[t.priority] ?? t.priority}</Pill>}
            <Pill tone={t.status === "closed" && t.resolution !== "done" ? "grey" : TONE[t.status] ?? "grey"}>{(t.status === "closed" && t.resolution && RESOLUTION_LABEL_RU[t.resolution]) || (STATUS_LABEL_RU[t.status] ?? t.status)}</Pill>
            <span className="w-16 shrink-0 text-right text-xs" style={{ color: "var(--muted)" }}>
              {when(t.updatedAt)}
            </span>
          </div>
        ))}
        {tasks.length === 0 && <p style={{ color: "var(--muted)" }}>Задач нет.</p>}
      </div>
    </div>
  );
}
