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
  blue: { bg: "#23324f", fg: "#a8c2f5" },
  violet: { bg: "#362a4f", fg: "#cdb6f5" },
  grey: { bg: "var(--surface-2)", fg: "var(--muted)" },
};
const STATUS_TONE: Record<string, keyof typeof CHIP> = {
  proposed: "grey",
  approved: "cyan",
  "in-progress": "blue",
  "in-review": "violet",
  "needs-human": "amber",
  closed: "green",
};
const firstLine = (s?: string | null) =>
  (s ?? "")
    .split("\n")
    .map((l) => l.replace(/[*`#>]/g, "").trim())
    .find(Boolean) ?? "";
// A body section by its "## " heading (Plan / Problem…): the text up to the next "## ".
const section = (body: string | null, re: RegExp) => {
  const s = (body ?? "").split(/^##\s+/m).find((x) => re.test(x.split("\n")[0]));
  return s?.slice(s.indexOf("\n") + 1).trim() || null;
};
const when = (d: Date | string | number) =>
  new Date(d).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function H2({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "#bcc3ce" }}>
      <span className="inline-block h-2 w-2 rounded-sm" style={{ background: "var(--accent)" }} />
      {children}
    </h2>
  );
}

// Small status badge for the feed: one colour per status, so a transition reads at a glance.
function StatusBadge({ s }: { s: string | null }) {
  if (!s) return <span style={{ color: "var(--muted)" }}>—</span>;
  const c = CHIP[STATUS_TONE[s] ?? "grey"];
  return (
    <span className="whitespace-nowrap rounded-full px-2 py-[1px] text-[12px] font-semibold" style={{ background: c.bg, color: c.fg }}>
      {STATUS_LABEL_RU[s] ?? s}
    </span>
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
// Type tag in front of every feed row: what kind of change this is. Red = something failed.
const TYPE: Record<string, [string, keyof typeof CHIP]> = {
  created: ["создана", "grey"],
  status: ["статус", "cyan"],
  comment: ["коммент", "grey"],
  "verify-pass": ["ревью", "green"],
  "verify-fail": ["ревью", "red"],
  forbidden: ["стоп", "red"],
  merged: ["PR", "green"],
  "deploy-pass": ["деплой", "green"],
  "deploy-fail": ["деплой", "red"],
  reverted: ["откат", "red"],
  disputed: ["спор", "amber"],
  regressed: ["регресс", "red"],
};
function TypeTag({ kind }: { kind: string }) {
  const [label, tone] = TYPE[kind] ?? [kind, "grey"];
  return (
    <span
      className="w-[72px] shrink-0 rounded px-1.5 py-[1px] text-center text-[11px] font-semibold uppercase tracking-wide"
      style={{ background: CHIP[tone].bg, color: CHIP[tone].fg }}
    >
      {label}
    </span>
  );
}
const who = (a: string) => (a === "owner" ? "Ты" : a === "worker" ? "Воркер" : a === "agent" ? "Агент" : a.replace(/^routine:/, ""));
function EventText({ e }: { e: Ev }) {
  const note = firstLine(e.note);
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-1.5">
      <span className="font-semibold">{who(e.actor)}:</span>
      {e.kind === "created" ? (
        <>
          создал
          {e.to && (
            <>
              <span style={{ color: "var(--muted)" }}>→</span> <StatusBadge s={e.to} />
            </>
          )}
        </>
      ) : e.kind === "status" ? (
        <>
          <StatusBadge s={e.from} /> <span style={{ color: "var(--muted)" }}>→</span> <StatusBadge s={e.to} />
        </>
      ) : (
        <span>{EVENT_RU[e.kind] ?? e.kind}</span>
      )}
      {note && (
        <span className="min-w-0 truncate" style={{ color: "var(--muted)" }}>
          · {note}
        </span>
      )}
    </span>
  );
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
    include: {
      project: { select: { name: true, repoUrl: true } },
      events: { orderBy: { at: "asc" } },
      hypothesis: { select: { id: true, key: true, name: true, bet: true } },
      observations: { orderBy: { lastSeen: "desc" }, select: { id: true, title: true } },
    },
  });
  if (!issue) notFound();

  const comments = (issue.comments ?? []) as IssueComment[];
  const waits = issue.status === "needs-human" || (issue.status === "proposed" && !issue.heldReason);
  const kind = issue.status === "needs-human" ? "stuck" : "gate";
  // A gate task without an explicit `ask` still needs a question, not just its title repeated.
  const agentNote = comments.findLast((c) => !isOwner(c.author))?.body?.trim() || null;
  const ask =
    issue.ask ??
    (kind === "stuck"
      ? (comments.at(-1)?.body?.trim() ?? issue.title)
      : isGate(issue.gate)
        ? `Зона «${GATES[issue.gate]}» — нужно твоё одобрение. Делаем?`
        : issue.source === "mailbox"
          ? "Входящее письмо — что с ним делать?"
          : "Агент предлагает это сделать. Берём в работу?");
  // What the owner is deciding on: why (first paragraph of Problem) and what the agent will do (Plan).
  const why = section(issue.body, /^(problem|проблема|что сломано|почему)/i)?.split(/\n\s*\n/)[0] ?? null;
  const plan =
    section(issue.body, /^(plan|план|что (изменить|менять|сделать))/i)?.replace(
      /^(\s*)- \[[ xX]\]\s*(\d+\.\s)?/gm,
      (_, sp, n) => sp + (n ?? "- "),
    ) ?? null;
  const yes =
    issue.action === "reply"
      ? "агент отправит ответ на письмо"
      : issue.action === "fix"
        ? "агент исправит код по письму"
        : plan
          ? "агент сделает по плану выше"
          : undefined;
  const snoozed = issue.scheduledFor && issue.scheduledFor > new Date() ? issue.scheduledFor : null;
  const source = issue.source ? (ROUTINE_LABEL_RU[issue.source] ?? issue.source) : null;

  // One feed: lifecycle events (TaskEvent, 4.67+) and comments, by time. Older tasks have no
  // events and fall back to createdAt/closedAt; comments without a date go last.
  const fallback: (Ev & { at: Date })[] = [
    ...(issue.createdAt ? [{ kind: "created", from: null, to: null, actor: issue.source ?? "agent", note: null, at: issue.createdAt }] : []),
    ...(issue.closedAt ? [{ kind: "status", from: null, to: "closed", actor: "agent", note: null, at: issue.closedAt }] : []),
  ];
  type Item = { t: number; ev?: Ev; c?: IssueComment };
  const feed: Item[] = [
    ...(issue.events.length ? issue.events : fallback).map((e) => ({ t: +new Date(e.at), ev: e })),
    ...comments.map((c) => ({ t: c.createdAt ? +new Date(c.createdAt) : Infinity, c })),
  ].sort((a, b) => a.t - b.t);

  return (
    <div className="flex min-w-0 flex-col gap-7 [overflow-wrap:anywhere]">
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
          {issue.heldReason && <Chip tone="grey">из письма</Chip>}
          {issue.verifyFails >= 2 && <Chip tone="red">ревью не прошло ×{issue.verifyFails}</Chip>}
          {snoozed && <Chip tone="red">не раньше {when(snoozed)}</Chip>}
          {issue.disputed && <Chip tone="red">ты не согласен</Chip>}
          <span className="py-[3px] font-mono text-[13px]" style={{ color: "var(--muted)" }}>
            #{issue.number}
            {issue.legacyNumber && ` (был #${issue.legacyNumber})`}
            {source && ` · ${source}`}
            {issue.priority && ` · ${PRIORITY_LABEL_RU[issue.priority] ?? issue.priority}`}
          </span>
        </div>
        <h1 className="text-[32px] font-bold leading-tight tracking-tight [text-wrap:balance]">{issue.title}</h1>
        {!waits && <TaskMenu id={issue.id} closed={issue.status === "closed"} />}
      </div>

      {waits && (
        <NeedsYou
          kind={kind}
          ask={ask}
          why={kind === "gate" ? why : null}
          plan={kind === "gate" ? plan : null}
          noPlan={kind === "gate" && !plan && issue.source !== "mailbox"}
          context={kind === "gate" ? agentNote : null}
          yes={yes}
          id={issue.id}
          number={issue.number}
          repoUrl={issue.project.repoUrl}
        />
      )}

      {(issue.hypothesis || issue.observations.length > 0) && (
        <section id="links" className="flex flex-col gap-1.5 text-sm">
          <H2>Связано</H2>
          {issue.hypothesis && (
            <Link href={`/hypotheses/${issue.hypothesis.id}`} style={{ color: "var(--accent)" }}>
              → гипотеза {issue.hypothesis.key} {issue.hypothesis.name ?? issue.hypothesis.bet}
            </Link>
          )}
          {issue.observations.map((o) => (
            <Link key={o.id} href={`/observations/${o.id}`} style={{ color: "var(--accent)" }}>
              → наблюдение: {o.title}
            </Link>
          ))}
        </section>
      )}

      {issue.body && (
        <section className="flex flex-col gap-3">
          <H2>Описание</H2>
          <div className="prose prose-invert max-w-none text-[15px] leading-relaxed" style={{ color: "var(--text)" }}>
            <Markdown>{issue.body}</Markdown>
          </div>
        </section>
      )}

      <section className="flex flex-col gap-1">
        <H2>История · {comments.length} комм.</H2>
        <div className="h-2" />
        {/* ponytail: native <details> — collapsed rows show one line, a click expands the full text. */}
        {feed.map((it, i) => {
          const c = it.c;
          const full = c ? c.body?.trim() : it.ev!.note?.trim();
          const more = !!full && (c ? true : full.includes("\n") || full.length > 100);
          const head = (
            <span className="flex min-w-0 items-center gap-3">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ background: c ? (isOwner(c.author) ? "var(--yellow)" : "var(--accent)") : eventDot(it.ev!) }}
              />
              <span className="w-[110px] shrink-0 font-mono text-[13px]" style={{ color: "var(--muted)" }}>
                {Number.isFinite(it.t) ? when(it.t) : "—"}
              </span>
              <TypeTag kind={c ? "comment" : it.ev!.kind} />
              {c ? (
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="shrink-0 font-semibold">{isOwner(c.author) ? "Ты" : c.author}:</span>
                  <span className="min-w-0 truncate">{firstLine(c.body) || "(пусто)"}</span>
                </span>
              ) : (
                <EventText e={it.ev!} />
              )}
            </span>
          );
          return more ? (
            <details key={i} className="group rounded-lg px-1" style={c ? { background: "var(--surface)" } : undefined}>
              <summary className="flex cursor-pointer list-none items-center gap-2 py-1.5 [&::-webkit-details-marker]:hidden">
                {head}
                <span className="ml-auto shrink-0 text-[12px] transition-transform group-open:rotate-90" style={{ color: "var(--muted)" }}>
                  ▶
                </span>
              </summary>
              <div className="prose prose-invert max-w-none pb-3 pl-[218px] pr-3 text-[15px] leading-relaxed" style={{ color: "var(--text)" }}>
                <Markdown>{full!}</Markdown>
              </div>
            </details>
          ) : (
            <div key={i} className="px-1 py-1.5">
              {head}
            </div>
          );
        })}
        <CommentBox id={issue.id} number={issue.number} repoUrl={issue.project.repoUrl} />
      </section>
    </div>
  );
}
