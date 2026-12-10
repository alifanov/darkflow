import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { STAGE_RU, STAGE_TONE } from "@/lib/hypotheses";
import { KIND_RU, KIND_TONE } from "@/lib/observations";
import { STATUS_LABEL_RU } from "@/lib/task-status";
import { Pill, when } from "@/components/Filters";
import { Markdown } from "@/components/Markdown";

export const dynamic = "force-dynamic";

function Field({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="flex gap-3">
      <span className="w-28 shrink-0">{label}</span>
      <div className="min-w-0 flex-1" style={{ color: "var(--text)" }}>
        <Markdown>{value}</Markdown>
      </div>
    </div>
  );
}

function H2({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "#bcc3ce" }}>
      {children}
    </h2>
  );
}

export default async function HypothesisPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const h = await prisma.hypothesis.findUnique({
    where: { id },
    include: {
      project: { select: { name: true } },
      tasks: { orderBy: { number: "asc" }, select: { id: true, number: true, title: true, status: true } },
      observations: { orderBy: { lastSeen: "desc" }, select: { id: true, title: true, kind: true, lastSeen: true } },
    },
  });
  if (!h) notFound();

  return (
    <div className="flex min-w-0 flex-col gap-6 [overflow-wrap:anywhere]">
      <Link href={`/hypotheses?project=${h.projectId}`} className="text-sm" style={{ color: "var(--accent)" }}>
        ‹ Гипотезы · {h.project.name}
      </Link>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone={STAGE_TONE[h.stage] ?? "grey"}>{STAGE_RU[h.stage] ?? h.stage}</Pill>
          <span className="font-mono text-sm" style={{ color: "var(--muted)" }}>
            {h.key}
          </span>
        </div>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight">{h.name ?? h.bet}</h1>
        <span className="text-sm" style={{ color: "var(--muted)" }}>
          создана {when(h.createdAt)}
          {h.until && ` · до ${when(h.until)}`}
          {h.closedAt && ` · закрыта ${when(h.closedAt)}`}
        </span>
      </div>

      <div className="flex flex-col gap-1.5 text-sm" style={{ color: "var(--muted)" }}>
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
        <Field label="Потрачено" value={h.moneySpent != null ? `$${h.moneySpent}` : null} />
      </div>

      {h.notes && (
        <section className="flex flex-col gap-2 text-sm leading-relaxed">
          <H2>Заметки</H2>
          <Markdown>{h.notes}</Markdown>
        </section>
      )}

      {h.tasks.length > 0 && (
        <section className="flex flex-col gap-2 text-sm">
          <H2>Задачи · {h.tasks.length}</H2>
          {h.tasks.map((t) => (
            <Link key={t.id} href={`/tasks/${t.id}`} style={{ color: "var(--accent)" }}>
              → #{t.number} {t.title} ({STATUS_LABEL_RU[t.status] ?? t.status})
            </Link>
          ))}
        </section>
      )}

      {h.observations.length > 0 && (
        <section className="flex flex-col gap-2 text-sm">
          <H2>Наблюдения · {h.observations.length}</H2>
          {h.observations.map((o) => (
            <Link key={o.id} href={`/observations/${o.id}`} className="flex items-center gap-2" style={{ color: "var(--accent)" }}>
              <Pill tone={KIND_TONE[o.kind]}>{KIND_RU[o.kind] ?? o.kind}</Pill>
              <span className="min-w-0 flex-1 truncate">{o.title}</span>
              <span className="text-xs" style={{ color: "var(--muted)" }}>
                {when(o.lastSeen)}
              </span>
            </Link>
          ))}
        </section>
      )}
    </div>
  );
}
