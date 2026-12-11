import { summaryRu } from "@/lib/routines";
import Link from "next/link";
import { Markdown } from "@/components/Markdown";
import { prisma } from "@/lib/prisma";
import { NeedsYou } from "@/components/NeedsYou";
import { SummaryButton } from "@/components/SummaryButton";

export const dynamic = "force-dynamic";

const PERIODS = { "24h": { days: 1, label: "24 ч" }, "7d": { days: 7, label: "7 дн" }, "30d": { days: 30, label: "30 дн" } } as const;
type Period = keyof typeof PERIODS;
const FILTERS = { all: "Все", errors: "Ошибки", shipped: "Закрыто" } as const;
type Filter = keyof typeof FILTERS;

// Distinct in lightness as well as hue, so neighbouring slices stay apart for everyone.
const SLICE_COLORS = ["#6fd0dc", "#e8b75a", "#6fd39a", "#a99cf0", "#f0938a"];
const OTHER_COLOR = "#68717e";

// Same rule the worker's logs use everywhere: a failed run carries `exit:` in its summary.
const isError = (summary: string) => summary.includes("exit:");

type FeedItem = {
  id?: string; at: Date; kind: "ship" | "error" | "run"; routine: string; text: string; project: string;
  sec?: number | null; output?: string;
  task?: { id: string; title: string; body: string | null; note: string | null; prUrl: string | null };
};

const fmtDur = (sec: number) => (sec < 60 ? `${sec}с` : sec < 3600 ? `${Math.round(sec / 60)}м` : `${(sec / 3600).toFixed(1)}ч`);

const ICON = { ship: "M5 12l5 5 9-10", error: "M6 6l12 12M18 6L6 18", run: "M5 12l5 5 9-10" };
const ICON_STYLE = {
  ship: { background: "#264034", color: "#9be3b9" },
  error: { background: "#572c27", color: "#f6a49b" },
  run: { background: "var(--surface-2)", color: "var(--muted)" },
};

const fmtTime = (d: Date) =>
  // The webapp runs on the owner's machine, so the server's local time is the owner's.
  d.toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ period?: string; f?: string; r?: string }> }) {
  const sp = await searchParams;
  const period: Period = sp.period && sp.period in PERIODS ? (sp.period as Period) : "24h";
  const filter: Filter = sp.f && sp.f in FILTERS ? (sp.f as Filter) : "all";
  const routineFilter = sp.r ?? "";
  const since = new Date(Date.now() - PERIODS[period].days * 86_400_000);

  const [runs, closed, waiting, projects] = await Promise.all([
    // Agent work only: a run that cost something, or one that failed. Idle probes are noise here.
    prisma.routineLog.findMany({
      where: { timestamp: { gte: since }, OR: [{ costUsd: { gt: 0 } }, { summary: { contains: "exit:" } }] },
      select: { id: true, projectId: true, routine: true, summary: true, costUsd: true, durationSec: true, timestamp: true },
      orderBy: { timestamp: "desc" },
    }),
    prisma.task.findMany({
      where: { resolution: "done", closedAt: { gte: since } },
      select: { id: true, number: true, title: true, body: true, comments: true, prUrl: true, closedAt: true, projectId: true },
      orderBy: { closedAt: "desc" },
    }),
    prisma.task.count({ where: { project: { active: true }, status: { in: ["proposed", "needs-human"] } } }),
    prisma.project.findMany({ select: { id: true, name: true } }),
  ]);
  const name = new Map(projects.map((p) => [p.id, p.name]));

  // Duration per routine: only runs the worker timed (4.86+).
  const durByRoutine = new Map<string, number[]>();
  for (const r of runs) if (r.durationSec != null) durByRoutine.set(r.routine, [...(durByRoutine.get(r.routine) ?? []), r.durationSec]);
  const durations = [...durByRoutine.entries()]
    .map(([routine, d]) => ({ routine, n: d.length, avg: Math.round(d.reduce((a, b) => a + b, 0) / d.length), max: Math.max(...d), sum: d.reduce((a, b) => a + b, 0) }))
    .sort((a, b) => b.avg - a.avg);
  const maxAvg = Math.max(1, ...durations.map((d) => d.avg));

  const errors = runs.filter((r) => isError(r.summary));
  const work = runs.length - errors.length;
  const spend = runs.reduce((s, r) => s + (r.costUsd ?? 0), 0);

  // Donut: share of agent runs per routine — top 5 by count, the rest folded into one slice.
  const byRoutine = new Map<string, number>();
  for (const r of runs) byRoutine.set(r.routine, (byRoutine.get(r.routine) ?? 0) + 1);
  const sorted = [...byRoutine.entries()].sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, 5).map(([label, n], i) => ({ label, n, color: SLICE_COLORS[i] }));
  const rest = sorted.slice(5);
  const slices = rest.length
    ? [...top, { label: `остальные ${rest.length} рутин`, n: rest.reduce((s, [, n]) => s + n, 0), color: OTHER_COLOR }]
    : top;
  const total = runs.length;
  let acc = 0;
  const gradient = slices
    .map((s) => {
      const from = acc;
      acc += (s.n / total) * 360;
      return `${s.color} ${from.toFixed(1)}deg ${acc.toFixed(1)}deg`;
    })
    .join(", ");

  const feed: FeedItem[] = [
    ...runs.map((r) => ({
      at: r.timestamp,
      kind: (isError(r.summary) ? "error" : "run") as FeedItem["kind"],
      routine: r.routine,
      text: summaryRu(r.summary),
      project: name.get(r.projectId) ?? "—",
      sec: r.durationSec,
      id: r.id,
    })),
    ...closed.map((t) => ({
      at: t.closedAt!,
      kind: "ship" as const,
      routine: "",
      text: `Закрыта #${t.number} — ${t.title}`,
      project: name.get(t.projectId) ?? "—",
      // The last comment is where the agent says what it did when closing.
      task: {
        id: t.id, title: t.title, body: t.body?.trim() || null, prUrl: t.prUrl,
        note: ((t.comments ?? []) as { body?: string }[]).at(-1)?.body?.trim() || null,
      },
    })),
  ]
    .filter((e) => !routineFilter || e.routine === routineFilter)
    .filter((e) => filter === "all" || (filter === "errors" ? e.kind === "error" : e.kind === "ship"))
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 40);

  // The agent's report, only for the runs the feed shows — the full set would drag every report in.
  const ids = feed.flatMap((e) => (e.id ? [e.id] : []));
  const outputs = new Map(
    (await prisma.routineLog.findMany({ where: { id: { in: ids } }, select: { id: true, output: true } })).map((l) => [l.id, l]),
  );
  for (const e of feed) {
    const l = e.id && outputs.get(e.id);
    if (!l) continue;
    const out = (l.output ?? "").trim();
    // A failed run keeps only the tail — that is where the error is.
    e.output = e.kind === "error" ? out.slice(-2000) : out;
  }

  const href = (p: Partial<{ period: Period; f: Filter; r: string }>) =>
    `/?period=${p.period ?? period}&f=${p.f ?? filter}${(p.r ?? routineFilter) ? `&r=${encodeURIComponent(p.r ?? routineFilter)}` : ""}`;
  const tiles = [
    { n: waiting, label: "остановились, ждут тебя", color: "var(--yellow)", to: "#needs" },
    { n: errors.length, label: "ошибок", color: errors.length ? "var(--red)" : "var(--green)", to: `${href({ f: "errors", r: "" })}#feed` },
    { n: closed.length, label: "задач закрыто", color: "var(--green)", to: `${href({ f: "shipped", r: "" })}#feed` },
    { n: work, label: "работ агентов", color: "var(--text)", to: `${href({ f: "all", r: "" })}#feed` },
  ];
  const pill = (on: boolean) => ({
    background: on ? "var(--text)" : "transparent",
    color: on ? "var(--bg)" : "var(--muted)",
    border: `1px solid ${on ? "var(--text)" : "var(--border)"}`,
  });

  return (
    <div className="flex flex-col gap-8">
      <NeedsYou />

      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-[32px] font-bold tracking-tight">Обзор</h1>
        <nav aria-label="Период" className="ml-auto flex gap-1 rounded-xl p-1" style={{ background: "var(--surface)" }}>
          {(Object.keys(PERIODS) as Period[]).map((p) => (
            <Link
              key={p}
              href={href({ period: p })}
              aria-current={p === period ? "page" : undefined}
              className="rounded-lg px-3 py-1.5 text-sm"
              style={{ background: p === period ? "var(--surface-2)" : undefined, color: p === period ? "var(--text)" : "var(--muted)" }}
            >
              {PERIODS[p].label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map((t) => (
          <Link key={t.label} href={t.to} className="flex flex-col gap-1.5 rounded-2xl p-4 hover:opacity-80" style={{ background: "var(--surface)" }}>
            <span className="font-mono text-3xl font-medium leading-none" style={{ color: t.color }}>
              {t.n}
            </span>
            <span className="text-sm">{t.label}</span>
          </Link>
        ))}
      </div>

      <SummaryButton key={period} period={period} />

      {total > 0 && (
        <section className="flex flex-wrap items-center gap-8 rounded-2xl p-6" style={{ background: "var(--surface)" }}>
          <div
            role="img"
            aria-label={`Работы агентов по рутинам: ${slices.map((s) => `${s.label} ${s.n}`).join(", ")}`}
            className="grid h-48 w-48 shrink-0 place-items-center rounded-full"
            style={{ background: `conic-gradient(${gradient})` }}
          >
            <div className="flex h-[120px] w-[120px] flex-col items-center justify-center rounded-full" style={{ background: "var(--surface)" }}>
              <span className="font-mono text-3xl font-medium">{total}</span>
              <span className="text-sm" style={{ color: "var(--muted)" }}>
                запусков
              </span>
            </div>
          </div>
          <div className="flex min-w-[260px] flex-1 flex-col gap-2.5">
            <h2 className="mb-1 flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "var(--muted)" }}>
              <span className="inline-block h-2 w-2 rounded-sm" style={{ background: "var(--accent)" }} />
              На что ушла работа
            </h2>
            {slices.map((s) => (
              <div key={s.label} className="grid grid-cols-[14px_1fr_40px_44px] items-center gap-2.5 text-sm">
                <span className="h-3 w-3 rounded-sm" style={{ background: s.color }} />
                <span className="font-mono">{s.label}</span>
                <span className="text-right font-mono">{s.n}</span>
                <span className="text-right" style={{ color: "var(--muted)" }}>
                  {Math.round((s.n / total) * 100)}%
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {durations.length > 0 && (
        <section className="flex flex-col gap-2.5 rounded-2xl p-6" style={{ background: "var(--surface)" }}>
          <h2 className="mb-1 flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "var(--muted)" }}>
            <span className="inline-block h-2 w-2 rounded-sm" style={{ background: "var(--accent)" }} />
            Сколько идут рутины
          </h2>
          <div className="grid grid-cols-[1fr_minmax(80px,2fr)_56px_56px_56px_40px] gap-2.5 text-[13px]" style={{ color: "var(--muted)" }}>
            <span>рутина</span>
            <span>среднее</span>
            <span className="text-right">сред.</span>
            <span className="text-right">макс.</span>
            <span className="text-right">всего</span>
            <span className="text-right">раз</span>
          </div>
          {durations.map((d) => (
            <Link
              key={d.routine}
              href={`${href({ r: d.routine === routineFilter ? "" : d.routine })}#feed`}
              className="grid grid-cols-[1fr_minmax(80px,2fr)_56px_56px_56px_40px] items-center gap-2.5 text-sm hover:opacity-80"
              aria-current={d.routine === routineFilter ? "true" : undefined}
            >
              <span className="truncate font-mono" style={{ color: d.routine === routineFilter ? "var(--accent)" : undefined }}>
                {d.routine}
              </span>
              <span className="h-2 rounded-full" style={{ background: "var(--accent)", width: `${(d.avg / maxAvg) * 100}%` }} />
              <span className="text-right font-mono">{fmtDur(d.avg)}</span>
              <span className="text-right font-mono" style={{ color: "var(--muted)" }}>
                {fmtDur(d.max)}
              </span>
              <span className="text-right font-mono" style={{ color: "var(--muted)" }}>
                {fmtDur(d.sum)}
              </span>
              <span className="text-right font-mono" style={{ color: "var(--muted)" }}>
                {d.n}
              </span>
            </Link>
          ))}
        </section>
      )}

      <section id="feed" className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "var(--muted)" }}>
            <span className="inline-block h-2 w-2 rounded-sm" style={{ background: "var(--accent)" }} />
            Последние работы
          </h2>
          {routineFilter && (
            <Link href={`${href({ r: "" })}#feed`} className="rounded-full px-3 py-1 font-mono text-[13px]" style={pill(true)}>
              {routineFilter} ✕
            </Link>
          )}
          <nav aria-label="Фильтр" className="ml-auto flex gap-1.5">
            {(Object.keys(FILTERS) as Filter[]).map((f) => (
              <Link key={f} href={href({ f })} className="rounded-full px-3 py-1 text-[13px]" style={pill(f === filter)}>
                {FILTERS[f]}
                {f === "errors" ? ` ${errors.length}` : ""}
              </Link>
            ))}
          </nav>
        </div>
        {feed.length === 0 && (
          <p className="py-4 text-sm" style={{ color: "var(--muted)" }}>
            За этот период ничего.
          </p>
        )}
        {feed.map((e, i) => {
          const row = (
            <>
            <span className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full" style={ICON_STYLE[e.kind]} aria-hidden="true">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round">
                <path d={ICON[e.kind]} />
              </svg>
            </span>
            <span className="w-28 shrink-0 font-mono text-[13px]" style={{ color: "var(--muted)" }}>
              {fmtTime(e.at)}
            </span>
            <span className="hidden w-44 shrink-0 truncate font-mono text-[13px] md:inline">{e.routine}</span>
            <span className="min-w-0 flex-1 truncate text-sm">{e.text}</span>
            {e.sec != null && (
              <span className="w-12 shrink-0 text-right font-mono text-[13px]" style={{ color: "var(--muted)" }}>
                {fmtDur(e.sec)}
              </span>
            )}
            <span className="shrink-0 text-[13px]" style={{ color: "var(--muted)" }}>
              {e.project}
            </span>
            </>
          );
          const cls = "flex items-center gap-3.5 rounded-lg px-4 py-2.5";
          // Any run opens to what the agent reported; a failed one to the tail of its output.
          if (e.task) {
            const t = e.task;
            return (
              <details key={i} className="rounded-lg" style={{ background: "var(--surface)" }}>
                <summary className={`${cls} cursor-pointer list-none`}>{row}</summary>
                <div className="flex max-h-[32rem] flex-col gap-3 overflow-auto break-words px-4 pb-4 text-sm leading-relaxed">
                  <b className="text-base">{t.title}</b>
                  {t.note && (
                    <div>
                      <div className="mb-1 text-[13px] uppercase tracking-[.1em]" style={{ color: "var(--muted)" }}>Что сделано</div>
                      <Markdown>{t.note}</Markdown>
                    </div>
                  )}
                  {t.body && (
                    <div>
                      <div className="mb-1 text-[13px] uppercase tracking-[.1em]" style={{ color: "var(--muted)" }}>Задача</div>
                      <Markdown>{t.body}</Markdown>
                    </div>
                  )}
                  <div className="flex gap-4">
                    <Link href={`/tasks/${t.id}`} style={{ color: "var(--accent)" }}>Открыть задачу →</Link>
                    {t.prUrl && <a href={t.prUrl} target="_blank" rel="noreferrer" style={{ color: "var(--accent)" }}>Pull request ↗</a>}
                  </div>
                </div>
              </details>
            );
          }
          return e.output ? (
            <details key={i} className="rounded-lg" style={{ background: "var(--surface)" }}>
              <summary className={`${cls} cursor-pointer list-none`}>{row}</summary>
              {e.output &&
                (e.kind === "error" ? (
                  <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words px-4 pb-3 font-mono text-xs" style={{ color: "var(--muted)" }}>
                    {e.output}
                  </pre>
                ) : (
                  <div className="max-h-96 overflow-auto break-words px-4 pb-3 text-sm leading-relaxed">
                    <Markdown>{e.output}</Markdown>
                  </div>
                ))}
            </details>
          ) : (
            <div key={i} className={cls} style={{ background: "var(--surface)" }}>
              {row}
            </div>
          );
        })}
        <p className="pt-2 text-sm" style={{ color: "var(--muted)" }}>
          Агенты за период:{" "}
          <Link href="/usage" style={{ color: "var(--accent)" }}>
            ${spend.toFixed(2)}
          </Link>{" "}
          по подписке, в прибыль не входит ·{" "}
          <Link href="/logs?idle=1" style={{ color: "var(--accent)" }}>
            все запуски
          </Link>
        </p>
      </section>
    </div>
  );
}
