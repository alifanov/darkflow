import Link from "next/link";
import { Pill } from "@/components/Filters";
import { STAGE_RU, STAGE_TONE } from "@/lib/hypotheses";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ProjectSettingsForm } from "@/components/ProjectSettingsForm";
import { readConstraints } from "@/lib/constraints";
import { MailboxSyncButton } from "@/components/MailboxSyncButton";
import { RoutineToggle } from "@/components/RoutineToggle";
import { readMailboxEnv, isMailboxConfigured } from "@/lib/mailbox-config";
import { formatUsd } from "@/lib/money";
import { nextRun, untilRu } from "@/lib/cron-next";
import { ROUTINE_LABEL_RU, effectiveRoutines, modulesWith, type EffectiveRoutine } from "@/lib/routines";
import { parseCron } from "@/lib/cron-preset";
import { GATES, isGate } from "@/lib/gates";

export const dynamic = "force-dynamic";

const TABS = [
  { key: "tasks", label: "Задачи" },
  { key: "routines", label: "Рутины" },
  { key: "mailbox", label: "Почта" },
  { key: "settings", label: "Настройки" },
] as const;
type TabKey = (typeof TABS)[number]["key"];
const isTab = (v?: string): v is TabKey => TABS.some((t) => t.key === v);

const MAILBOX_PAGE_SIZE = 25;
const WEEKDAY = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
function whenRu(d: Date, now = new Date()): string {
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 0) return hm;
  if (days === 1) return `завтра ${hm}`;
  if (days < 7) return `${WEEKDAY[d.getDay()]} ${hm}`;
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
}
const dayRu = (d: Date) => d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });

function H2({ children, color = "var(--muted)" }: { children: React.ReactNode; color?: string }) {
  return (
    <h2 className="mb-1 flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color }}>
      <span className="inline-block h-2 w-2 rounded-sm" style={{ background: color === "var(--muted)" ? "var(--accent)" : "currentColor" }} />
      {children}
    </h2>
  );
}

function Tiles({ tiles }: { tiles: { n: string; label: string; color?: string }[] }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.label} className="flex flex-col gap-1.5 rounded-xl p-4" style={{ background: "var(--surface)" }}>
          <span className="font-mono text-[28px] font-medium leading-none" style={{ color: t.color ?? "var(--text)" }}>
            {t.n}
          </span>
          <span className="text-[13px]" style={{ color: "#c9d0da" }}>
            {t.label}
          </span>
        </div>
      ))}
    </div>
  );
}

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; page?: string }>;
}) {
  const { id } = await params;
  const { tab, page } = await searchParams;
  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      tasks: { where: { status: { not: "closed" } }, orderBy: { number: "desc" } },
      routineConfigs: { orderBy: { name: "asc" } },
      hypotheses: { where: { stage: { in: ["testing", "measuring"] } }, orderBy: { createdAt: "desc" }, select: { id: true, key: true, name: true, bet: true, stage: true } },
      _count: { select: { observations: { where: { status: "open" } } } },
      analyticsSnapshots: { orderBy: { capturedAt: "desc" }, take: 1 },
      routineLogs: {
        where: { routine: "observability-check", costUsd: { gt: 0 } },
        orderBy: { timestamp: "desc" },
        take: 1,
        select: { timestamp: true, summary: true },
      },
    },
  });
  if (!project) notFound();

  const activeTab: TabKey = isTab(tab) ? tab : "tasks";
  const routines = effectiveRoutines(project.modules, project.routineConfigs);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="text-[32px] font-bold tracking-tight">{project.name}</h1>
        {project.domain && (
          <a
            href={project.domain.startsWith("http") ? project.domain : `https://${project.domain}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-sm"
            style={{ color: "var(--accent)" }}
          >
            {project.domain.replace(/^https?:\/\//, "")}
          </a>
        )}
      </div>

      <nav aria-label="Разделы проекта" className="-mt-1 flex gap-1 border-b" style={{ borderColor: "var(--border)" }}>
        {TABS.map((t) => {
          const on = activeTab === t.key;
          return (
            <Link
              key={t.key}
              href={t.key === "tasks" ? `/projects/${project.id}` : `/projects/${project.id}?tab=${t.key}`}
              aria-current={on ? "page" : undefined}
              className="-mb-px border-b-2 px-3 py-2 text-[15px]"
              style={{ color: on ? "var(--text)" : "var(--muted)", borderBottomColor: on ? "var(--accent)" : "transparent", fontWeight: on ? 600 : 400 }}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>

      {activeTab === "tasks" && (
        <TasksTab
          projectId={project.id}
          tasks={project.tasks}
          profit={project.analyticsSnapshots[0]?.profit7d ?? null}
          routines={routines}
          hypotheses={project.hypotheses}
          openObservations={project._count.observations}
        />
      )}
      {activeTab === "routines" && <RoutinesList projectId={project.id} routines={routines} />}
      {activeTab === "mailbox" && (
        <MailboxTab
          projectId={project.id}
          localPath={project.localPath}
          page={Math.max(1, parseInt(page ?? "1", 10) || 1)}
          check={routines.find((r) => r.name === "mailbox-check")}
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
            observabilityTool: project.observabilityTool ?? null,
            observabilityUrl: project.observabilityUrl ?? null,
            settingsUpdatedAt: project.settingsUpdatedAt ?? null,
            adsEnabled: routines.find((r) => r.name === "ads-review")?.enabled ?? false,
            adsModules: {
              on: modulesWith(routines, "ads-review", true),
              off: modulesWith(routines, "ads-review", false),
            },
            routineCount: routines.filter((r) => r.enabled).length,
            constraints: readConstraints(project.localPath),
            lastSnapshot: project.analyticsSnapshots[0]
              ? { revenue7d: project.analyticsSnapshots[0].revenue7d, capturedAt: project.analyticsSnapshots[0].capturedAt }
              : null,
            lastObsCheck: project.routineLogs[0] ?? null,
          }}
        />
      )}
    </div>
  );
}

type TaskRow = {
  id: string;
  number: number;
  title: string;
  status: string;
  gate: string | null;
  heldReason: string | null;
  verifyFails: number;
  scheduledFor: Date | null;
};

// One chip per row: the most important thing about why the task sits where it sits.
function chipOf(i: TaskRow): string | null {
  if (i.scheduledFor && i.scheduledFor > new Date()) return `отложено до ${dayRu(i.scheduledFor)}`;
  if (i.verifyFails >= 2) return `ревью ×${i.verifyFails}`;
  if (isGate(i.gate)) return GATES[i.gate].toLowerCase();
  if (i.heldReason) return "из письма";
  return null;
}

function TasksTab({
  projectId,
  tasks,
  profit,
  routines,
  hypotheses,
  openObservations,
}: {
  projectId: string;
  tasks: TaskRow[];
  profit: number | null;
  routines: EffectiveRoutine[];
  hypotheses: { id: string; key: string; name: string | null; bet: string; stage: string }[];
  openObservations: number;
}) {
  const waits = (i: TaskRow) => i.status === "needs-human" || (i.status === "proposed" && isGate(i.gate) && !i.heldReason);
  const groups = [
    { title: "Ждут тебя", color: "var(--yellow)", items: tasks.filter(waits) },
    { title: "Предложено", items: tasks.filter((i) => i.status === "proposed" && !waits(i)) },
    { title: "Одобрено", items: tasks.filter((i) => i.status === "approved") },
    { title: "В работе", items: tasks.filter((i) => i.status === "in-progress" || i.status === "in-review") },
  ];
  const upcoming = routines
    .filter((r) => r.enabled)
    .map((r) => ({ name: r.name, at: nextRun(r.cron) }))
    .filter((r): r is { name: string; at: Date } => r.at !== null)
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, 5);
  const off = routines.filter((r) => !r.enabled).length;

  return (
    <div className="flex flex-wrap items-start gap-x-8 gap-y-6">
      <div className="flex min-w-0 flex-[999_1_480px] flex-col gap-6">
        <Tiles
          tiles={[
            { n: String(groups[0].items.length), label: "ждут тебя", color: groups[0].items.length ? "var(--yellow)" : undefined },
            { n: String(groups[1].items.length), label: "предложено" },
            { n: String(groups[2].items.length + groups[3].items.length), label: "одобрено и в работе" },
            { n: profit == null ? "—" : formatUsd(profit), label: "прибыль 7 дн" },
          ]}
        />
        {tasks.length === 0 && <p style={{ color: "var(--muted)" }}>Открытых задач нет.</p>}
        {groups.map(
          (g) =>
            g.items.length > 0 && (
              <section key={g.title} className="flex flex-col gap-1.5">
                <H2 color={g.color ?? "#bcc3ce"}>{g.title}</H2>
                {g.items.map((i) => {
                  const chip = chipOf(i);
                  return (
                    <Link
                      key={i.id}
                      href={`/tasks/${i.id}`}
                      className="flex items-center gap-3 rounded-[10px] px-3.5 py-3 hover:brightness-110"
                      style={{ background: "var(--surface)", color: "var(--text)" }}
                    >
                      <span className="w-12 shrink-0 font-mono text-[13px]" style={{ color: "var(--muted)" }}>
                        #{i.number}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{i.title}</span>
                      {chip && (
                        <span className="shrink-0 rounded-full px-2 py-0.5 text-xs" style={{ background: "#433922", color: "#f2cf8a" }}>
                          {chip}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </section>
            ),
        )}
      </div>

      <aside aria-label="Рутины" className="flex min-w-0 flex-[1_1_260px] flex-col gap-3 border-l pl-6" style={{ borderColor: "var(--border)" }}>
        <h2 className="text-base font-semibold">Дальше по расписанию</h2>
        {upcoming.length === 0 && (
          <span className="text-sm" style={{ color: "var(--muted)" }}>
            Включённых рутин нет.
          </span>
        )}
        {upcoming.map((r) => (
          <div key={r.name} className="flex justify-between gap-3 pb-2.5" style={{ borderBottom: "1px solid var(--border)" }}>
            <span className="min-w-0 truncate">{r.name}</span>
            <span className="flex flex-col items-end gap-0.5 whitespace-nowrap">
              <span className="font-mono text-sm">{whenRu(r.at)}</span>
              <span className="text-xs" style={{ color: "var(--muted)" }}>
                {untilRu(r.at)}
              </span>
            </span>
          </div>
        ))}
        <Link href={`/projects/${projectId}?tab=routines`} className="text-sm" style={{ color: "var(--accent)" }}>
          Все {routines.length} рутин{off ? ` · ${off} выключено` : ""}
        </Link>

        <h2 className="mt-4 text-base font-semibold">Гипотезы в работе</h2>
        {hypotheses.length === 0 && (
          <span className="text-sm" style={{ color: "var(--muted)" }}>
            Нет активных.
          </span>
        )}
        {hypotheses.map((h) => (
          <Link key={h.id} href={`/hypotheses/${h.id}`} className="flex items-start gap-2 pb-2.5 hover:brightness-125" style={{ borderBottom: "1px solid var(--border)" }}>
            <span className="shrink-0 pt-0.5 font-mono text-xs" style={{ color: "var(--muted)" }}>
              {h.key}
            </span>
            <span className="line-clamp-2 min-w-0 flex-1 text-sm leading-snug">{h.name ?? h.bet}</span>
            <Pill tone={STAGE_TONE[h.stage] ?? "grey"}>{STAGE_RU[h.stage] ?? h.stage}</Pill>
          </Link>
        ))}
        <Link href={`/hypotheses?project=${projectId}`} className="text-sm" style={{ color: "var(--accent)" }}>
          Все гипотезы
        </Link>
        <Link href={`/observations?project=${projectId}&status=open`} className="text-sm" style={{ color: "var(--accent)" }}>
          Открытые наблюдения · {openObservations}
        </Link>
      </aside>
    </div>
  );
}

// Routines tab: the effective schedule grouped by cadence; the checkbox switches a routine,
// the row opens its editor.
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
        const group = rows.filter((r) => r.kind === c.kind);
        if (group.length === 0) return null;
        return (
          <section key={c.kind} className="flex flex-col gap-1.5">
            <H2>{c.title}</H2>
            {group.map((r) => (
              <div
                key={r.name}
                className="flex items-center gap-3 rounded-lg py-2.5 pl-3.5 pr-2"
                style={{ background: "var(--surface)", color: r.enabled ? "var(--text)" : "var(--muted)" }}
              >
                <RoutineToggle
                  projectId={projectId}
                  name={r.name}
                  enabled={r.enabled}
                  modulesIfOn={modulesWith(routines, r.name, true)}
                  modulesIfOff={modulesWith(routines, r.name, false)}
                />
                <Link href={`/projects/${projectId}/routines/${r.name}`} className="flex min-w-0 flex-1 items-center gap-3" style={{ color: "inherit" }}>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-mono text-sm">{r.name}</span>
                    <span className="truncate text-[13px]" style={{ color: "var(--muted)" }}>
                      {ROUTINE_LABEL_RU[r.name] ?? ""}
                    </span>
                  </span>
                  <span className="flex flex-col items-end whitespace-nowrap">
                    <span className="font-mono text-[13px]" style={{ color: r.at ? "var(--accent)" : "var(--muted)" }}>
                      {r.at ? whenRu(r.at) : "выкл"}
                    </span>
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
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}

async function MailboxTab({ projectId, localPath, page, check }: { projectId: string; localPath: string | null; page: number; check?: EffectiveRoutine }) {
  const configured = isMailboxConfigured(readMailboxEnv(localPath));
  const where = { projectId };
  const [emails, total, unseen] = await Promise.all([
    prisma.email.findMany({
      where,
      orderBy: { sentAt: "desc" },
      skip: (page - 1) * MAILBOX_PAGE_SIZE,
      take: MAILBOX_PAGE_SIZE,
      select: { id: true, subject: true, fromAddr: true, seen: true, sentAt: true },
    }),
    prisma.email.count({ where }),
    prisma.email.count({ where: { ...where, seen: false } }),
  ]);
  const next = check?.enabled ? nextRun(check.cron) : null;
  const totalPages = Math.max(1, Math.ceil(total / MAILBOX_PAGE_SIZE));

  return (
    <div className="flex flex-col gap-5">
      {configured ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl px-4 py-3" style={{ background: "#264034" }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9be3b9" strokeWidth={2.6} strokeLinecap="round" aria-hidden="true">
            <path d="M5 12l5 5 9-10" />
          </svg>
          <span className="flex-1" style={{ color: "#d6f5e3" }}>
            Ящик подключён · {next ? `следующая проверка ${whenRu(next)}` : "разбор почты выключен"}
          </span>
          <MailboxSyncButton projectId={projectId} />
        </div>
      ) : (
        <div className="flex flex-col gap-2 rounded-xl p-5" style={{ background: "var(--surface)" }}>
          <p>Почта этого проекта ещё не подключена.</p>
          <ol className="list-decimal space-y-1 pl-5 text-sm" style={{ color: "var(--muted)" }}>
            <li>Укажи «Папку» проекта во вкладке «Настройки».</li>
            <li>
              Добавь <span className="font-mono">MAILBOX_IMAP_HOST / PORT / USER / PASSWORD</span> в <span className="font-mono">&lt;папка&gt;/.env</span>.
            </li>
            <li>Вернись сюда и нажми «Забрать почту».</li>
          </ol>
        </div>
      )}

      {total > 0 && (
        <div className="grid grid-cols-3 gap-2.5">
          {[
            { n: String(total), label: "писем всего" },
            { n: String(unseen), label: "новых" },
            { n: emails[0]?.sentAt && page === 1 ? dayRu(emails[0].sentAt) : "—", label: "последнее письмо" },
          ].map((t) => (
            <div key={t.label} className="flex flex-col gap-1.5 rounded-xl p-4" style={{ background: "var(--surface)" }}>
              <span className="font-mono text-[28px] font-medium leading-none">{t.n}</span>
              <span className="text-[13px]" style={{ color: "#c9d0da" }}>
                {t.label}
              </span>
            </div>
          ))}
        </div>
      )}

      {emails.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <H2>Письма</H2>
          {emails.map((e) => (
            <Link
              key={e.id}
              href={`/projects/${projectId}/mail/${e.id}`}
              className="flex items-center gap-3 rounded-[10px] px-3.5 py-2.5 hover:brightness-110"
              style={{ background: "var(--surface)", color: "var(--text)", fontWeight: e.seen ? 400 : 600 }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={e.seen ? "var(--muted)" : "var(--accent)"} strokeWidth={2} aria-hidden="true">
                <path d="M3 6h18v12H3zM3 7l9 6 9-6" />
              </svg>
              <span className="min-w-0 flex-1 truncate">{e.subject || "(без темы)"}</span>
              <span className="hidden max-w-[220px] truncate text-[13px] font-normal sm:inline" style={{ color: "var(--muted)" }}>
                {e.fromAddr.replace(/<.*>/, "").replace(/"/g, "").trim() || e.fromAddr}
              </span>
              <span className="w-16 shrink-0 text-right font-mono text-[13px] font-normal" style={{ color: "var(--muted)" }}>
                {e.sentAt ? dayRu(e.sentAt) : "—"}
              </span>
            </Link>
          ))}
        </section>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm" style={{ color: "var(--muted)" }}>
          {page > 1 ? (
            <Link href={`/projects/${projectId}?tab=mailbox&page=${page - 1}`} style={{ color: "var(--accent)" }}>
              ← Новее
            </Link>
          ) : (
            <span>← Новее</span>
          )}
          <span>
            Страница {page} из {totalPages}
          </span>
          {page < totalPages ? (
            <Link href={`/projects/${projectId}?tab=mailbox&page=${page + 1}`} style={{ color: "var(--accent)" }}>
              Старше →
            </Link>
          ) : (
            <span>Старше →</span>
          )}
        </div>
      )}

      <p className="text-sm" style={{ color: "var(--muted)" }}>
        Агент разбирает письма и пишет черновики ответов. Ответ клиенту уходит только после твоего «Отправить ответ».
      </p>
    </div>
  );
}
