import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Markdown } from "@/components/Markdown";
import type { IssueComment } from "@/lib/task-status";
import { GATES, isGate } from "@/lib/gates";
import { STATUS_LABEL_RU, PRIORITY_LABEL_RU, RESOLUTION_LABEL_RU } from "@/lib/task-status";
import { ROUTINE_LABEL_RU } from "@/lib/routines";
import { NeedsYou, TaskMenu, CommentBox } from "@/components/TaskActions";

export const dynamic = "force-dynamic";

const CHIP: Record<string, { bg: string; fg: string }> = {
  amber: { bg: "#544523", fg: "#f2cf8a" },
  red: { bg: "#572c27", fg: "#f6a49b" },
  green: { bg: "#264034", fg: "#9be3b9" },
  cyan: { bg: "#1f3a3e", fg: "#9be6ef" },
  grey: { bg: "var(--surface-2)", fg: "var(--muted)" },
};
const STATUS_TONE: Record<string, keyof typeof CHIP> = {
  approved: "cyan",
  "in-progress": "cyan",
  "in-review": "cyan",
  closed: "green",
};
const when = (d: Date | string) =>
  new Date(d).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const firstLine = (s?: string) =>
  (s ?? "")
    .split("\n")
    .map((l) => l.replace(/[*`#>]/g, "").trim())
    .find(Boolean) ?? "—";

function H2({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "#bcc3ce" }}>
      <span className="inline-block h-2 w-2 rounded-sm" style={{ background: "var(--accent)" }} />
      {children}
    </h2>
  );
}

function Chip({ tone, children }: { tone: keyof typeof CHIP; children: React.ReactNode }) {
  return (
    <span className="rounded-full px-2.5 py-[3px] text-[13px] font-semibold" style={{ background: CHIP[tone].bg, color: CHIP[tone].fg }}>
      {children}
    </span>
  );
}

// Agents comment under their routine name; the owner writes as "owner".
const isOwner = (a?: string) => !a || a === "owner" || a === "human";

type Ev = { kind: string; from: string | null; to: string | null; actor: string; note: string | null };
const EVENT_RU: Record<string, string> = {
  "verify-pass": "ревью прошло",
  "verify-fail": "ревью не прошло",
  forbidden: "остановка у запретной зоны",
  merged: "PR влит",
  "deploy-pass": "проверка на живом сайте прошла",
  "deploy-fail": "проверка на живом сайте не прошла",
  reverted: "откачено",
  disputed: "не согласен",
};
const who = (a: string) => (a === "owner" ? "Ты" : a === "worker" ? "Воркер" : a === "agent" ? "Агент" : a.replace(/^routine:/, ""));
const st = (s: string | null) => (s ? (STATUS_LABEL_RU[s] ?? s) : "—");
function eventText(e: Ev) {
  const what =
    e.kind === "created" ? `создал → ${st(e.to)}` : e.kind === "status" ? `${st(e.from)} → ${st(e.to)}` : (EVENT_RU[e.kind] ?? e.kind);
  return `${who(e.actor)}: ${what}${e.note ? ` · ${e.note.split("\n")[0].slice(0, 120)}` : ""}`;
}
const eventDot = (e: Ev) =>
  e.actor === "owner"
    ? "var(--yellow)"
    : /fail|forbidden|reverted/.test(e.kind)
      ? "var(--red)"
      : /pass|merged/.test(e.kind) || e.to === "closed"
        ? "var(--green)"
        : "var(--muted)";

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const issue = await prisma.task.findUnique({
    where: { id },
    include: { project: { select: { name: true, repoUrl: true } }, events: { orderBy: { at: "asc" } } },
  });
  if (!issue) notFound();

  const comments = (issue.comments ?? []) as IssueComment[];
  const waits = issue.status === "needs-human" || (issue.status === "proposed" && !issue.heldReason);
  const kind = issue.status === "needs-human" ? "stuck" : "gate";
  const ask = issue.ask ?? (kind === "stuck" ? comments.at(-1)?.body?.trim() : null) ?? issue.title;
  const snoozed = issue.scheduledFor && issue.scheduledFor > new Date() ? issue.scheduledFor : null;
  const source = issue.source ? (ROUTINE_LABEL_RU[issue.source] ?? issue.source) : null;

  // Lifecycle from TaskEvent (4.67+); older tasks have none and fall back to createdAt/closedAt.
  type Row = { dot: string; t: Date | string; text: string };
  const lifecycle: (Row | null)[] = issue.events.length
    ? issue.events.map((e) => ({ dot: eventDot(e), t: e.at, text: eventText(e) }))
    : [
        issue.createdAt && { dot: "var(--muted)", t: issue.createdAt, text: issue.source ? `Создана: ${issue.source}` : "Создана" },
        issue.closedAt && { dot: "var(--green)", t: issue.closedAt, text: "Закрыта" },
      ];
  const history = [
    ...lifecycle,
    ...comments
      .filter((c) => c.createdAt)
      .map((c) => ({
        dot: isOwner(c.author) ? "var(--yellow)" : "var(--accent)",
        t: c.createdAt!,
        text: `${isOwner(c.author) ? "Ты" : c.author}: ${firstLine(c.body)}`,
      })),
  ]
    .filter((h): h is Row => h !== null)
    .sort((a, b) => +new Date(a.t) - +new Date(b.t));

  return (
    <div className="mx-auto flex max-w-[780px] flex-col gap-7">
      <Link href={`/projects/${issue.projectId}`} className="flex items-center gap-1.5 text-sm" style={{ color: "var(--accent)" }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true">
          <path d="M15 18l-6-6 6-6" />
        </svg>
        {issue.project.name}
      </Link>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone={waits ? "amber" : (STATUS_TONE[issue.status] ?? "grey")}>
            {waits ? "ждёт тебя" : ((issue.resolution && RESOLUTION_LABEL_RU[issue.resolution]) ?? STATUS_LABEL_RU[issue.status] ?? issue.status)}
          </Chip>
          {isGate(issue.gate) && <Chip tone="amber">{GATES[issue.gate]}</Chip>}
          {issue.heldReason && <Chip tone="grey">{issue.heldReason === "weekly-cap" ? "ждёт недельного лимита" : "из письма"}</Chip>}
          {issue.verifyFails >= 2 && <Chip tone="red">ревью не прошло ×{issue.verifyFails}</Chip>}
          {snoozed && <Chip tone="red">не раньше {when(snoozed)}</Chip>}
          {issue.disputed && <Chip tone="red">ты не согласен</Chip>}
          <span className="py-[3px] font-mono text-[13px]" style={{ color: "var(--muted)" }}>
            #{issue.number}
            {source && ` · ${source}`}
            {issue.priority && ` · ${PRIORITY_LABEL_RU[issue.priority] ?? issue.priority}`}
          </span>
        </div>
        <h1 className="text-[32px] font-bold leading-tight tracking-tight [text-wrap:balance]">{issue.title}</h1>
        {!waits && <TaskMenu id={issue.id} closed={issue.status === "closed"} />}
      </div>

      {waits && <NeedsYou kind={kind} ask={ask} id={issue.id} number={issue.number} repoUrl={issue.project.repoUrl} />}

      {issue.body && (
        <section className="flex flex-col gap-3">
          <H2>Описание</H2>
          <div className="prose prose-invert max-w-none text-[15px] leading-relaxed" style={{ color: "var(--text)" }}>
            <Markdown>{issue.body}</Markdown>
          </div>
        </section>
      )}

      {history.length > 0 && (
        <section className="flex flex-col gap-3">
          <H2>История</H2>
          {history.map((h, i) => (
            <div key={i} className="flex items-baseline gap-3">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: h.dot }} />
              <span className="w-[110px] shrink-0 font-mono text-[13px]" style={{ color: "var(--muted)" }}>
                {when(h.t)}
              </span>
              <span className="min-w-0 truncate">{h.text}</span>
            </div>
          ))}
        </section>
      )}

      <section className="flex flex-col gap-3">
        <H2>Комментарии · {comments.length}</H2>
        {comments.map((c, i) => (
          <article key={i} className="flex flex-col gap-2 rounded-xl p-4" style={{ background: "var(--surface)" }}>
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="grid h-7 w-7 place-items-center rounded-full text-xs font-bold"
                style={isOwner(c.author) ? { background: "#544523", color: "#f2cf8a" } : { background: "#25494f", color: "#9be6ef" }}
              >
                {isOwner(c.author) ? "Я" : "DF"}
              </span>
              <span className="font-semibold">{isOwner(c.author) ? "Ты" : c.author}</span>
              {c.createdAt && (
                <span className="text-[13px]" style={{ color: "var(--muted)" }}>
                  {when(c.createdAt)}
                </span>
              )}
            </div>
            <div className="prose prose-invert max-w-none text-[15px] leading-relaxed" style={{ color: "var(--text)" }}>
              {c.body ? <Markdown>{c.body}</Markdown> : <span style={{ color: "var(--muted)" }}>(пусто)</span>}
            </div>
          </article>
        ))}
        <CommentBox id={issue.id} number={issue.number} repoUrl={issue.project.repoUrl} />
      </section>
    </div>
  );
}
