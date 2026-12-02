import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { GATES, isGate } from "@/lib/gates";
import { TodayRow, type TodayItem } from "@/components/TodayRow";
import type { IssueComment } from "@/components/IssueTableRow";

export const dynamic = "force-dynamic";

const GATE_ICON: Record<string, string> = {
  money: "M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
  "public-words": "M4 5h16v11H8l-4 4z",
  data: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  legal: "M12 3v18M5 7h14M7 7l-3 7h6zM17 7l-3 7h6z",
  "system-rules": "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  direction: "M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z",
  none: "M9 9a3 3 0 1 1 4 2.8c-.6.3-1 .9-1 1.6V15M12 18h.01",
};
const STUCK_ICON = "M15 7a4 4 0 1 1-3.9 5H3v4h3v-2h2v2h3.1A4 4 0 0 1 15 7z";

// The question the owner sees: the routine's own one-liner, else what the agent last said,
// else the title. Agents always comment before parking a task, so the fallback is rarely blank.
function questionOf(t: { ask: string | null; title: string; comments: unknown }): string {
  if (t.ask) return t.ask;
  const last = ((t.comments as IssueComment[] | null) ?? []).at(-1)?.body ?? "";
  const line = last
    .split("\n")
    .map((l) => l.replace(/[*`#>]/g, "").trim())
    .find(Boolean);
  if (!line) return t.title;
  return line.length > 160 ? `${line.slice(0, 157)}…` : line;
}

export default async function TodayPage() {
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const active = { project: { active: true } };
  const select = { id: true, number: true, title: true, ask: true, gate: true, comments: true, project: { select: { name: true, repoUrl: true } } };

  const [gates, stuck, held, shipped, pausedWaiting] = await Promise.all([
    prisma.issue.findMany({ where: { ...active, status: "proposed", heldReason: null }, select, orderBy: { number: "desc" } }),
    prisma.issue.findMany({ where: { ...active, status: "needs-human" }, select, orderBy: { number: "desc" } }),
    prisma.issue.findMany({ where: { ...active, status: "proposed", heldReason: { not: null } }, select, orderBy: { number: "desc" } }),
    prisma.issue.count({ where: { ...active, status: "closed", closedAt: { gte: weekAgo } } }),
    prisma.issue.findMany({ where: { project: { active: false }, status: { in: ["proposed", "needs-human"] } }, select: { ...select, status: true }, orderBy: { number: "desc" } }),
  ]);

  const toItem = (kind: TodayItem["kind"]) => (t: (typeof gates)[number]): TodayItem => ({
    id: t.id,
    number: t.number,
    repoUrl: t.project.repoUrl,
    project: t.project.name,
    kind,
    question: kind === "gate" ? (t.ask ?? t.title) : questionOf(t),
    chip: kind === "stuck" ? "агент застрял" : isGate(t.gate) ? GATES[t.gate] : "решение",
    icon: kind === "stuck" ? STUCK_ICON : GATE_ICON[t.gate ?? "none"] ?? GATE_ICON.none,
  });

  const tiles = [
    { n: gates.length, label: "решить", color: "var(--yellow)", bg: "#3a3322" },
    { n: stuck.length, label: "помочь агенту", color: "var(--yellow)", bg: "var(--surface)" },
    { n: shipped, label: "сделано само за неделю", color: "var(--green)", bg: "#264034" },
  ];

  return (
    <div className="flex max-w-5xl flex-col gap-8">
      <h1 className="text-[32px] font-bold tracking-tight">Сегодня</h1>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {tiles.map((t) => (
          <div key={t.label} className="flex flex-col gap-2.5 rounded-2xl p-5" style={{ background: t.bg }}>
            <span className="font-mono text-[44px] font-medium leading-none" style={{ color: t.color }}>
              {t.n}
            </span>
            <span className="text-[15px]" style={{ color: "var(--text)" }}>
              {t.label}
            </span>
          </div>
        ))}
      </div>

      {gates.length + stuck.length === 0 && (
        <p className="text-lg" style={{ color: "var(--muted)" }}>
          Вопросов нет — автопилот справляется сам.
        </p>
      )}

      {[
        { title: "Решить", items: gates.map(toItem("gate")) },
        { title: "Помочь агенту", items: stuck.map(toItem("stuck")) },
      ]
        .filter((g) => g.items.length > 0)
        .map((g) => (
          <section key={g.title} className="flex flex-col gap-2">
            <h2 className="mb-1 flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "#f2cf8a" }}>
              <span className="inline-block h-2 w-2 rounded-sm" style={{ background: "var(--yellow)" }} />
              {g.title}
            </h2>
            {g.items.map((it) => (
              <TodayRow key={it.id} item={it} />
            ))}
          </section>
        ))}

      {held.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm" style={{ color: "var(--muted)" }}>
            {held.length} готовых задач ждут недельного лимита автоодобрения — можно одобрить руками
          </summary>
          <div className="mt-2 flex flex-col gap-2">
            {held.map((t) => <TodayRow key={t.id} item={toItem("gate")(t)} />)}
          </div>
        </details>
      )}
      {pausedWaiting.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm" style={{ color: "var(--muted)" }}>
            {pausedWaiting.length} задач в проектах на паузе — не запустятся, пока проект выключен
          </summary>
          <div className="mt-2 flex flex-col gap-2">
            {pausedWaiting.map((t) => <TodayRow key={t.id} item={toItem(t.status === "needs-human" ? "stuck" : "gate")(t)} />)}
          </div>
        </details>
      )}
    </div>
  );
}
