import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { IssueTableRow, type IssueComment } from "@/components/IssueTableRow";
import { DeleteProjectButton } from "@/components/DeleteProjectButton";
import { LocalTime } from "@/components/LocalTime";
import { RoutineLogsTable } from "@/components/RoutineLogsTable";
import { ProjectSettingsForm } from "@/components/ProjectSettingsForm";
import { ProjectConstraintsForm } from "@/components/ProjectConstraintsForm";
import { readConstraints } from "@/lib/constraints";
import { MailboxRow } from "@/components/MailboxRow";
import { MailboxSyncButton } from "@/components/MailboxSyncButton";
import { readMailboxEnv, isMailboxConfigured } from "@/lib/mailbox-config";
import { STATUS_COLORS, STATUS_TEXT } from "@/lib/status-colors";
import { formatUsd } from "@/lib/money";
import { nextRun, untilRu } from "@/lib/cron-next";
import { ROUTINE_LABEL_RU, effectiveRoutines, type EffectiveRoutine } from "@/lib/routines";
import { parseCron } from "@/lib/cron-preset";

export const dynamic = "force-dynamic";

const CARDS: { key: string; label: string; statuses: string[] }[] = [
  { key: "needs-human", label: "Ждут тебя", statuses: ["needs-human"] },
  { key: "proposed", label: "Предложено", statuses: ["proposed"] },
  { key: "approved", label: "Одобрено", statuses: ["approved"] },
  { key: "in-progress", label: "В работе", statuses: ["in-progress"] },
  { key: "in-review", label: "На ревью", statuses: ["in-review"] },
];

const TABS: { key: "issues" | "logs" | "routines" | "mailbox" | "settings"; label: string }[] = [
  { key: "issues", label: "Задачи" },
  { key: "routines", label: "Рутины" },
  { key: "logs", label: "Запуски" },
  { key: "mailbox", label: "Почта" },
  { key: "settings", label: "Настройки" },
];

type TabKey = (typeof TABS)[number]["key"];

const MAILBOX_PAGE_SIZE = 25;

function isTab(v: string | undefined): v is TabKey {
  return (
    v === "issues" ||
    v === "logs" ||
    v === "routines" ||
    v === "mailbox" ||
    v === "settings"
  );
}

function TableContainer({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ border: "1px solid var(--border)", borderRadius: 8, overflow: "hidden" }}>
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  );
}

function TableHead({ cols }: { cols: string[] }) {
  return (
    <thead>
      <tr style={{ background: "var(--surface)", borderBottom: "1px solid var(--border)" }}>
        {cols.map((col) => (
          <th
            key={col}
            className="py-2 px-4 text-xs font-medium uppercase tracking-wider text-left"
            style={{ color: "var(--muted)" }}
          >
            {col}
          </th>
        ))}
      </tr>
    </thead>
  );
}

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ filter?: string; tab?: string; page?: string }>;
}) {
  const { id } = await params;
  const { filter, tab, page } = await searchParams;
  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      issues: { where: { status: { not: "closed" } }, orderBy: [{ status: "asc" }, { number: "desc" }] },
      securityStatus: true,
      architectureStatus: true,
      workerStatus: true,
      routineLogs: { where: { timestamp: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } }, orderBy: { timestamp: "desc" }, select: { id: true, routine: true, summary: true, output: true, costUsd: true, totalTokens: true, timestamp: true } },
      routineConfigs: { orderBy: { name: "asc" } },
      analyticsSnapshots: { orderBy: { capturedAt: "desc" }, take: 1 },
    },
  });

  if (!project) notFound();
  const snap = project.analyticsSnapshots[0] ?? null;

  // Cross-project spend rollups (by day / project / model / routine) live on the
  // dedicated /analytics page now.

  const PRIORITY_ORDER: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
  const activeTab: TabKey = isTab(tab) ? tab : "issues";

  // Mailbox tab: load paginated emails + detect whether IMAP creds are configured.
  // Only do this work when the tab is active so other tabs stay cheap.
  const mailboxPage = Math.max(1, parseInt(page ?? "1", 10) || 1);
  const mailboxConfigured =
    activeTab === "mailbox" ? isMailboxConfigured(readMailboxEnv(project.localPath)) : false;
  const [emails, totalEmails] =
    activeTab === "mailbox"
      ? await prisma.$transaction([
          prisma.email.findMany({
            where: { projectId: project.id },
            orderBy: { sentAt: "desc" },
            skip: (mailboxPage - 1) * MAILBOX_PAGE_SIZE,
            take: MAILBOX_PAGE_SIZE,
          }),
          prisma.email.count({ where: { projectId: project.id } }),
        ])
      : [[], 0];

  const sortedIssues = project.issues
    .map((i) => ({ ...i, comments: (i.comments ?? null) as IssueComment[] | null }))
    .sort((a, b) => {
      const pa = PRIORITY_ORDER[a.priority ?? ""] ?? 99;
      const pb = PRIORITY_ORDER[b.priority ?? ""] ?? 99;
      if (pa !== pb) return pa - pb;
      return b.number - a.number;
    });

  // Single-select filter: `filter` is one card key. Unset (or unknown) → show
  // everything.
  const selectedCard = CARDS.find((c) => c.key === filter) ?? null;
  const displayed = selectedCard
    ? sortedIssues.filter((i) => selectedCard.statuses.includes(i.status))
    : sortedIssues;
  const headingLabel = selectedCard?.label ?? "Все задачи";

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3">
        <Link href="/projects" className="text-sm" style={{ color: "var(--muted)" }}>
          ← Проекты
        </Link>
        <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
          <div className="flex flex-col gap-1.5">
            <h1 className="text-[32px] font-bold tracking-tight">{project.name}</h1>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm" style={{ color: "var(--muted)" }}>
              {project.domain && (
                <a
                  href={project.domain.startsWith("http") ? project.domain : `https://${project.domain}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono"
                  style={{ color: "var(--accent)" }}
                >
                  {project.domain.replace(/^https?:\/\//, "")}
                </a>
              )}
              <a href={project.repoUrl} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent)" }}>
                GitHub
              </a>
              <span>
                ветка <span className="font-mono" style={{ color: "var(--text)" }}>{project.branch}</span>
              </span>
              {project.lastSyncedAt && (
                <span>
                  обновлено <LocalTime date={project.lastSyncedAt} />
                </span>
              )}
            </div>
          </div>
          {snap && (
            <div className="flex items-baseline gap-2.5 font-mono text-sm" title="За 7 дней. Подписка на агентов не входит.">
              <span>
                <span style={{ color: "var(--muted)" }}>выручка </span>
                {snap.revenue7d == null ? "?" : formatUsd(snap.revenue7d)}
              </span>
              <span style={{ color: "var(--muted)" }}>−</span>
              <span>
                <span style={{ color: "var(--muted)" }}>маркетинг </span>
                {formatUsd((snap.adsSpend7d ?? 0) + (snap.otherSpend7d ?? 0))}
              </span>
              <span style={{ color: "var(--muted)" }}>=</span>
              <span
                className="font-semibold"
                style={{ color: snap.profit7d == null ? "var(--yellow)" : snap.profit7d < 0 ? "var(--red)" : snap.profit7d > 0 ? "var(--green)" : "var(--text)" }}
              >
                {snap.profit7d == null ? "нет выручки" : formatUsd(snap.profit7d)}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="flex gap-1 mb-6 border-b" style={{ borderColor: "var(--border)" }}>
        {TABS.map((t) => {
          const isActive = activeTab === t.key;
          const href = t.key === "issues" ? `/projects/${project.id}` : `/projects/${project.id}?tab=${t.key}`;
          return (
            <Link
              key={t.key}
              href={href}
              className="px-4 py-2 text-sm border-b-2 -mb-px transition-colors"
              style={{
                color: isActive ? "var(--text)" : "var(--muted)",
                borderBottomColor: isActive ? "var(--accent)" : "transparent",
                fontWeight: isActive ? 600 : 400,
              }}
            >
              {t.label}
            </Link>
          );
        })}
      </div>

      {activeTab === "issues" && (
        <div className="flex flex-col gap-6">
          <UpcomingRuns projectId={project.id} routines={effectiveRoutines(project.modules, project.routineConfigs)} />
          <IssuesTab
            projectId={project.id}
            issues={sortedIssues}
            selectedKey={selectedCard?.key ?? null}
            displayed={displayed}
            headingLabel={headingLabel}
            minPriority={project.minPriority}
          />
        </div>
      )}

      {activeTab === "logs" && <RoutineLogsList logs={project.routineLogs} />}

      {activeTab === "routines" && (
        <RoutinesList projectId={project.id} routines={effectiveRoutines(project.modules, project.routineConfigs)} />
      )}

      {activeTab === "mailbox" && (
        <MailboxTab
          projectId={project.id}
          configured={mailboxConfigured}
          emails={emails}
          total={totalEmails}
          page={mailboxPage}
        />
      )}

      {activeTab === "settings" && (
        <ProjectSettingsForm
          projectId={project.id}
          initialValues={{
            name: project.name,
            active: project.active,
            slug: project.slug ?? null,
            domain: project.domain ?? null,
            stagingUrl: project.stagingUrl ?? null,
            localPath: project.localPath ?? null,
            branch: project.branch,
            language: project.language,
            mergeStrategy: project.mergeStrategy,
            minPriority: project.minPriority,
            maxConcurrent: project.maxConcurrent,
            fixedCostsMonthly: project.fixedCostsMonthly ?? null,
            revenueManualMonthly: project.revenueManualMonthly ?? null,
            autoApproveWeekly: project.autoApproveWeekly,
            obsTool: project.obsTool ?? null,
            obsUrl: project.obsUrl ?? null,
            settingsUpdatedAt: project.settingsUpdatedAt ?? null,
          }}
        />
      )}

      {activeTab === "settings" && (
        <div className="mt-8">
          <ProjectConstraintsForm
            projectId={project.id}
            initialConstraints={readConstraints(project.localPath)}
            hasLocalPath={Boolean(project.localPath?.trim())}
          />
        </div>
      )}

      {activeTab === "settings" && (
        <div className="mt-8 flex flex-wrap items-center gap-3 rounded-2xl px-5 py-4" style={{ border: "1px solid #593430" }}>
          <DeleteProjectButton projectId={project.id} projectName={project.name} />
          <span className="text-sm" style={{ color: "var(--muted)" }}>
            Удаляет проект из Dark Flow вместе с задачами и логами. Репозиторий и сайт не трогает. Отменить нельзя.
          </span>
        </div>
      )}
    </div>
  );
}

// «Дальше по расписанию»: the next few enabled routines by their next run. A row without its
// own cron runs on the catalog default — the same fallback the worker's by-repo config uses.
const WEEKDAY = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
function whenRu(d: Date, now = new Date()): string {
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 0) return hm;
  if (days === 1) return `завтра ${hm}`;
  if (days < 7) return `${WEEKDAY[d.getDay()]} ${hm}`;
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
}

// Routines tab: the effective schedule grouped by cadence; each row opens the routine editor.
const CADENCE: { kind: string; title: string }[] = [
  { kind: "minutes", title: "Каждые несколько минут" },
  { kind: "hourly", title: "Каждый час" },
  { kind: "daily", title: "Каждый день" },
  { kind: "weekly", title: "Раз в неделю" },
  { kind: "monthly", title: "Раз в месяц" },
  { kind: "custom", title: "Своё расписание" },
];

function RoutinesList({ projectId, routines }: { projectId: string; routines: EffectiveRoutine[] }) {
  const rows = routines.map((r) => ({ ...r, kind: parseCron(r.cron).kind, at: r.enabled ? nextRun(r.cron) : null }));
  return (
    <div className="grid grid-cols-1 items-start gap-x-6 gap-y-7 lg:grid-cols-2">
      {CADENCE.map((c) => {
        const group = rows.filter((r) => r.kind === c.kind).sort((a, b) => Number(b.enabled) - Number(a.enabled));
        if (group.length === 0) return null;
        return (
          <section key={c.kind} className="flex flex-col gap-1.5">
            <h2 className="mb-1.5 flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "var(--muted)" }}>
              <span className="inline-block h-2 w-2 rounded-sm" style={{ background: "var(--accent)" }} />
              {c.title}
            </h2>
            {group.map((r) => (
              <Link
                key={r.name}
                href={`/projects/${projectId}/routines/${r.name}`}
                className="flex items-center gap-3 rounded-lg px-3.5 py-2.5 hover:brightness-110"
                style={{ background: "var(--surface)", color: "var(--text)", opacity: r.enabled ? 1 : 0.55 }}
              >
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: r.enabled ? "var(--green)" : "var(--muted)" }} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-mono text-sm">{r.name}</span>
                  <span className="truncate text-[13px]" style={{ color: "var(--muted)" }}>
                    {ROUTINE_LABEL_RU[r.name] ?? ""}
                  </span>
                </span>
                <span className="flex flex-col items-end whitespace-nowrap">
                  <span className="font-mono text-[13px]">{r.at ? whenRu(r.at) : "выкл"}</span>
                  {r.at && (
                    <span className="text-xs" style={{ color: "var(--muted)" }}>
                      {untilRu(r.at)}
                    </span>
                  )}
                </span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true">
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </Link>
            ))}
          </section>
        );
      })}
    </div>
  );
}

function UpcomingRuns({ projectId, routines }: { projectId: string; routines: EffectiveRoutine[] }) {
  const upcoming = routines
    .filter((r) => r.enabled)
    .map((r) => ({ name: r.name, at: nextRun(r.cron) }))
    .filter((r): r is { name: string; at: Date } => r.at !== null)
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, 6);
  const enabled = routines.filter((r) => r.enabled).length;

  return (
    <section className="flex flex-col gap-3 rounded-2xl p-5" style={{ background: "var(--surface)" }}>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "var(--muted)" }}>
          <span className="inline-block h-2 w-2 rounded-sm" style={{ background: "var(--accent)" }} />
          Дальше по расписанию
        </h2>
        <Link href={`/projects/${projectId}?tab=routines`} className="ml-auto text-sm" style={{ color: "var(--accent)" }}>
          Все рутины · включено {enabled}
        </Link>
      </div>
      {upcoming.length === 0 && <span className="text-sm" style={{ color: "var(--muted)" }}>Включённых рутин нет.</span>}
      <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {upcoming.map((r) => (
          <div key={r.name} className="flex items-start justify-between gap-3 py-2.5" style={{ borderBottom: "1px solid var(--border)" }}>
            <span className="min-w-0 truncate font-mono text-sm">{r.name}</span>
            <span className="flex flex-col items-end gap-0.5 whitespace-nowrap">
              <span className="font-mono text-sm">{whenRu(r.at)}</span>
              <span className="text-xs" style={{ color: "var(--muted)" }}>
                {untilRu(r.at)}
              </span>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

// Priority rank: critical=0 (most important) … low=3 (least). An issue is "below
// the project's minimum" when its rank is greater than the threshold's rank.
const PRIORITY_RANK: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
function isBelowPriorityThreshold(priority: string | null, minPriority: string): boolean {
  const pr = PRIORITY_RANK[priority ?? ""];
  const tr = PRIORITY_RANK[minPriority] ?? 2;
  return pr !== undefined && pr > tr;
}

function IssuesTab({
  projectId,
  issues,
  selectedKey,
  displayed,
  headingLabel,
  minPriority,
}: {
  projectId: string;
  issues: {
    id: string;
    number: number;
    title: string;
    body: string | null;
    status: string;
    priority: string | null;
    url: string | null;
    scheduledFor?: Date | string | null;
    comments?: IssueComment[] | null;
  }[];
  selectedKey: string | null;
  displayed: typeof issues;
  headingLabel: string;
  minPriority: string;
}) {
  // One card selected at a time; clicking the active card clears the filter.
  const toggleHref = (key: string) =>
    key === selectedKey ? `/projects/${projectId}` : `/projects/${projectId}?filter=${key}`;

  return (
    <>
      {issues.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-6">
          {CARDS.map((card) => {
            const count = issues.filter((i) => card.statuses.includes(i.status)).length;
            const isActive = card.key === selectedKey;
            const accent = STATUS_TEXT[card.key] ?? "var(--muted)";
            return (
              <Link
                key={card.key}
                href={toggleHref(card.key)}
                className="rounded-lg border p-4 flex flex-col gap-1 transition-colors"
                style={{
                  // Card is tinted with its status colour always; active state just brightens the border.
                  background: STATUS_COLORS[card.key] ?? "var(--surface)",
                  borderColor: isActive ? accent : "var(--border)",
                }}
              >
                <span className="text-2xl font-bold" style={{ color: accent }}>
                  {count}
                </span>
                <span className="text-xs" style={{ color: "var(--muted)" }}>
                  {card.label}
                </span>
              </Link>
            );
          })}
        </div>
      )}

      {issues.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold mb-3" style={{ color: "var(--text)" }}>
            {headingLabel} ({displayed.length})
          </h2>
          {displayed.length > 0 ? (
            <TableContainer>
              <TableHead cols={["#", "Задача", "Приоритет", "Статус", "Действия"]} />
              <tbody>
                {displayed.map((issue) => {
                  // Close + Fix in cmux are always available; Approve only makes
                  // sense before the issue clears the approval gate — hidden once
                  // approved or in-progress.
                  const canApprove = issue.status === "proposed";
                  return (
                    <IssueTableRow
                      key={issue.id}
                      issue={issue}
                      belowThreshold={isBelowPriorityThreshold(issue.priority, minPriority)}
                      showApprove={canApprove}
                      showLaunch
                      showClose
                      showTaskLink={issue.status === "proposed"}
                    />
                  );
                })}
              </tbody>
            </TableContainer>
          ) : (
            <p style={{ color: "var(--muted)" }}>В этой категории задач нет.</p>
          )}
        </section>
      )}

      {issues.length === 0 && (
        <p style={{ color: "var(--muted)" }}>Задач пока нет.</p>
      )}
    </>
  );
}


function RoutineLogsList({
  logs,
}: {
  logs: { id: string; routine: string; summary: string; output: string | null; costUsd: number | null; totalTokens: number | null; timestamp: Date }[];
}) {
  if (logs.length === 0) {
    return <p style={{ color: "var(--muted)" }}>Запусков пока не было.</p>;
  }
  return (
    <section>
      <h2 className="text-lg font-semibold mb-3" style={{ color: "var(--text)" }}>
        Recent runs ({logs.length})
      </h2>
      <RoutineLogsTable
        logs={logs.map((l) => ({
          id: l.id,
          routine: l.routine,
          summary: l.summary,
          output: l.output,
          costUsd: l.costUsd,
          totalTokens: l.totalTokens,
          timestamp: l.timestamp.toISOString(),
        }))}
      />
    </section>
  );
}

function MailboxTab({
  projectId,
  configured,
  emails,
  total,
  page,
}: {
  projectId: string;
  configured: boolean;
  emails: { id: string; fromAddr: string; subject: string; body: string; seen: boolean; sentAt: Date | null }[];
  total: number;
  page: number;
}) {
  // Empty + unconfigured → guide the user to set the mailbox up.
  if (emails.length === 0 && !configured) {
    return (
      <section>
        <h2 className="text-lg font-semibold mb-3" style={{ color: "var(--text)" }}>
          Почта
        </h2>
        <div className="rounded-lg border p-6" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
          <p className="mb-2" style={{ color: "var(--text)" }}>
            Почта этого проекта ещё не подключена.
          </p>
          <ol className="list-decimal pl-5 text-sm space-y-1" style={{ color: "var(--muted)" }}>
            <li>Укажи <span className="font-mono">Local path</span> проекта во вкладке «Настройки».</li>
            <li>
              Добавь <span className="font-mono">MAILBOX_IMAP_HOST / PORT / USER / PASSWORD</span> в{" "}
              <span className="font-mono">&lt;localPath&gt;/.env</span>.
            </li>
            <li>Вернись сюда и нажми «Забрать почту».</li>
          </ol>
        </div>
      </section>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / MAILBOX_PAGE_SIZE));
  const hasPrev = page > 1;
  const hasNext = page < totalPages;

  return (
    <section>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-semibold" style={{ color: "var(--text)" }}>
          Почта ({total})
        </h2>
        <MailboxSyncButton projectId={projectId} />
      </div>

      {emails.length > 0 ? (
        <>
          <TableContainer>
            <TableHead cols={["Когда", "От кого", "Тема", ""]} />
            <tbody>
              {emails.map((e) => (
                <MailboxRow
                  key={e.id}
                  href={`/projects/${projectId}/mail/${e.id}`}
                  fromAddr={e.fromAddr}
                  subject={e.subject}
                  seen={e.seen}
                  sentAt={e.sentAt ? e.sentAt.toISOString() : null}
                />
              ))}
            </tbody>
          </TableContainer>

          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4 text-sm">
              {hasPrev ? (
                <Link href={`/projects/${projectId}?tab=mailbox&page=${page - 1}`} style={{ color: "var(--accent)" }}>
                  ← Новее
                </Link>
              ) : (
                <span style={{ color: "var(--muted)" }}>← Новее</span>
              )}
              <span style={{ color: "var(--muted)" }}>
                Страница {page} из {totalPages}
              </span>
              {hasNext ? (
                <Link href={`/projects/${projectId}?tab=mailbox&page=${page + 1}`} style={{ color: "var(--accent)" }}>
                  Старше →
                </Link>
              ) : (
                <span style={{ color: "var(--muted)" }}>Старше →</span>
              )}
            </div>
          )}
        </>
      ) : (
        <p style={{ color: "var(--muted)" }}>
          Писем пока нет. Нажми «Забрать почту», чтобы получить свежие.
        </p>
      )}
    </section>
  );
}

