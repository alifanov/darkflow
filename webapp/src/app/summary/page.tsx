import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatUsd } from "@/lib/money";
import { LocalTime } from "@/components/LocalTime";

export const dynamic = "force-dynamic";

// The daily summary of the autonomous loop — built from the DB on every request, no agent:
// what shipped, the queues, what needs the owner, money. The page the owner opens once a day.
const DAY = 86_400_000;

// Engine output that means the subscription ran dry — the loop is waiting, not broken.
const LIMIT_PATTERNS = ["%usage limit%", "%rate limit%", "%hit your limit%", "%quota%exceeded%"];

export default async function SummaryPage() {
  const since = new Date(Date.now() - DAY);
  const [settings, projects, urgent, limitHits, autoUsed] = await Promise.all([
    prisma.settings.findUnique({ where: { id: "global" }, select: { paused: true, pausedAt: true } }),
    prisma.project.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      include: {
        analyticsSnapshots: { orderBy: { capturedAt: "desc" }, take: 1, select: { profit7d: true, revenue7d: true } },
        issues: {
          where: { OR: [{ status: { not: "closed" } }, { closedAt: { gte: since } }] },
          select: { status: true, closedAt: true },
        },
        alerts: { select: { key: true, title: true, severity: true } },
        routineLogs: { where: { timestamp: { gte: since } }, select: { summary: true, costUsd: true, routine: true } },
      },
    }),
    prisma.issue.findMany({
      where: { status: { in: ["needs-human", "in-review", "approved", "proposed"] }, priority: "critical", project: { active: true } },
      orderBy: { createdAt: "asc" },
      select: { number: true, title: true, status: true, project: { select: { id: true, name: true } } },
    }),
    prisma.$queryRaw<{ projectId: string; n: bigint }[]>`
      SELECT "projectId", COUNT(*)::bigint AS n FROM "RoutineLog"
      WHERE "timestamp" >= now() - interval '24 hours' AND "output" ILIKE ANY (${LIMIT_PATTERNS})
      GROUP BY "projectId"`,
    // Same count as the weekly cap in POST /api/tasks.
    prisma.issue.groupBy({
      by: ["projectId"],
      where: { autoApproved: true, priority: { not: "critical" }, createdAt: { gte: new Date(Date.now() - 7 * DAY) } },
      _count: true,
    }),
  ]);
  const autoByProject = new Map(autoUsed.map((r) => [r.projectId, r._count]));
  const limited = new Map(limitHits.map((r) => [r.projectId, Number(r.n)]));

  const rows = projects.map((p) => {
    const count = (s: string) => p.issues.filter((i) => i.status === s).length;
    return {
      id: p.id,
      name: p.name,
      profit: p.analyticsSnapshots[0]?.profit7d ?? null,
      noRevenue: p.analyticsSnapshots[0] ? p.analyticsSnapshots[0].revenue7d == null : true,
      shipped: p.issues.filter((i) => i.status === "closed").length,
      inReview: count("in-review"),
      approved: count("approved"),
      proposed: count("proposed"),
      needsHuman: count("needs-human"),
      errors: p.routineLogs.filter((l) => l.summary.includes("exit:")).length,
      verifyReviews: p.routineLogs.filter((l) => l.routine === "verify-task" && l.summary.startsWith("reviewed")).length,
      tokens: p.routineLogs.reduce((sum, l) => sum + (l.costUsd ?? 0), 0),
      alerts: p.alerts.sort((a, b) => (a.severity === "critical" ? -1 : 0) - (b.severity === "critical" ? -1 : 0)),
      limited: limited.get(p.id) ?? 0,
      autoUsed: autoByProject.get(p.id) ?? 0,
      autoCap: p.autoApproveWeekly,
    };
  });
  const totalNeedsHuman = rows.reduce((s, r) => s + r.needsHuman, 0);
  const anyLimited = rows.some((r) => r.limited > 0);

  const cell = "py-2 px-3 text-right text-sm font-mono";
  const muted = { color: "var(--muted)" };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-baseline gap-3">
        <h1 className="text-2xl font-bold">Summary</h1>
        <span className="text-sm" style={muted}>last 24 hours · active projects</span>
      </div>

      {settings?.paused && (
        <div className="rounded px-4 py-3 text-sm font-semibold" style={{ background: "var(--red)", color: "#1a1408" }}>
          ⏸ Dark Flow is paused{settings.pausedAt && <> since <LocalTime date={settings.pausedAt} /></>} — no agent
          runs, no merges. Probes still run.
        </div>
      )}
      {anyLimited && (
        <div className="rounded px-4 py-3 text-sm" style={{ border: "1px solid var(--border)", background: "var(--surface)" }}>
          ⚠️ Subscription limit reached in the last 24h — agent routines wait for the limit to reset (critical tasks
          too). Bash probes keep running.
        </div>
      )}

      {/* Critical first: incidents, domain renewals at ≤ 7 days, failed reverts. */}
      {urgent.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider" style={{ color: "var(--red)" }}>
            Critical — {urgent.length}
          </h2>
          {urgent.map((t) => (
            <Link
              key={`${t.project.id}-${t.number}`}
              href={`/projects/${t.project.id}`}
              className="text-sm no-underline hover:underline"
              style={{ color: "var(--text)" }}
            >
              <span style={muted}>{t.project.name} #{t.number} · {t.status}</span> — {t.title}
            </Link>
          ))}
        </section>
      )}

      <section style={{ border: "1px solid var(--border)", borderRadius: 8, overflow: "hidden" }}>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr style={{ background: "var(--surface)", borderBottom: "1px solid var(--border)" }}>
              {["Project", "Profit 7d", "Shipped", "In review", "Approved", "Proposed", "Needs human", "Auto 7d", "Errors", "Tokens", "Alerts"].map((c, i) => (
                <th key={c} className={`py-2 px-3 text-xs font-medium uppercase tracking-wider ${i === 0 || i === 10 ? "text-left" : "text-right"}`} style={muted}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} style={{ borderBottom: "1px solid var(--border)" }}>
                <td className="py-2 px-3 font-semibold">
                  <Link href={`/projects/${r.id}`} className="no-underline hover:underline" style={{ color: "var(--text)" }}>
                    {r.name}
                  </Link>
                  {r.limited > 0 && <span title="subscription limit hit" style={muted}> ⚠️</span>}
                </td>
                <td className={cell} style={{ color: r.profit == null ? "var(--muted)" : r.profit < 0 ? "var(--red)" : "var(--green)" }}
                    title={r.noRevenue ? "no revenue hook or no snapshot yet" : undefined}>
                  {formatUsd(r.profit)}
                </td>
                <td className={cell} style={r.shipped ? { color: "var(--green)" } : muted}>{r.shipped || "—"}</td>
                <td className={cell} style={r.inReview ? undefined : muted} title={`${r.verifyReviews} verify-task review(s) in 24h`}>{r.inReview || "—"}</td>
                <td className={cell} style={r.approved ? undefined : muted}>{r.approved || "—"}</td>
                <td className={cell} style={r.proposed ? { color: "var(--accent)" } : muted}>{r.proposed || "—"}</td>
                <td className={cell} style={r.needsHuman ? { color: "#c084fc" } : muted}>{r.needsHuman ? `${r.needsHuman} 👤` : "—"}</td>
                <td className={cell} title="auto-approved this week / weekly cap (critical not counted)"
                    style={r.autoUsed >= r.autoCap ? { color: "var(--red)" } : r.autoUsed ? undefined : muted}>
                  {r.autoUsed}/{r.autoCap}
                </td>
                <td className={cell} style={r.errors ? { color: "var(--red)" } : muted}>{r.errors || "—"}</td>
                <td className={cell} style={muted}>{r.tokens ? formatUsd(Math.round(r.tokens * 100) / 100) : "—"}</td>
                <td className="py-2 px-3 text-xs">
                  {r.alerts.length === 0 ? <span style={muted}>—</span> : r.alerts.map((a) => (
                    <div key={a.key} style={{ color: a.severity === "critical" ? "var(--red)" : "#e3b341" }}>{a.title}</div>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <p className="text-xs" style={muted}>
        {totalNeedsHuman} task(s) need you across active projects. Shipped = tasks closed in 24h. Tokens = routine cost
        estimate in 24h (subscription — not money, not in profit). Auto 7d = auto-approved tasks in 7 days / weekly cap — at the cap new findings go to Proposed.
      </p>
    </div>
  );
}
