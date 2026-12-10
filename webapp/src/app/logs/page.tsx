import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { RoutineLogsTable } from "@/components/RoutineLogsTable";
import { GlobalLogsChart, type MinutePoint } from "@/components/GlobalLogsChart";

export const dynamic = "force-dynamic";

// An idle run: no agent spent anything and nothing failed (cheap probes, "skipped — no
// approved tasks"). ~98% of a day's runs; hidden by default so real work and errors show.
const isIdle = (l: { costUsd: number | null; summary: string }) => !l.costUsd && !l.summary.includes("exit:");

export default async function GlobalLogsPage({ searchParams }: { searchParams: Promise<{ idle?: string }> }) {
  const showIdle = (await searchParams).idle === "1";
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [logs, projects, minuteRaw] = await Promise.all([
    prisma.routineLog.findMany({
      where: { timestamp: { gte: since } },
      orderBy: { timestamp: "desc" },
      select: {
        id: true,
        projectId: true,
        routine: true,
        summary: true,
        output: true,
        sessionId: true,
        costUsd: true,
        totalTokens: true,
        timestamp: true,
      },
    }),
    prisma.project.findMany({ select: { id: true, name: true } }),
    // Per-minute success/error counts over the last 24h. Error = `exit:` in the
    // summary, the same rule as logIsError() in LogRow.tsx.
    prisma.$queryRaw<{ minute: Date; ok: number; err: number }[]>`
      SELECT date_trunc('minute', "timestamp")                      AS minute,
             COUNT(*) FILTER (WHERE "summary" NOT LIKE '%exit:%')::int AS ok,
             COUNT(*) FILTER (WHERE "summary" LIKE '%exit:%')::int     AS err
      FROM "RoutineLog"
      WHERE "timestamp" >= now() - interval '24 hours'
      GROUP BY minute
      ORDER BY minute ASC`,
  ]);

  const projectName = new Map(projects.map((p) => [p.id, p.name]));
  const idleCount = logs.filter(isIdle).length;
  const rows = (showIdle ? logs : logs.filter((l) => !isIdle(l))).map((l) => ({
    id: l.id,
    routine: l.routine,
    summary: l.summary,
    output: l.output,
    sessionId: l.sessionId,
    costUsd: l.costUsd,
    totalTokens: l.totalTokens,
    timestamp: l.timestamp.toISOString(),
    project: projectName.get(l.projectId) ?? "(deleted)",
  }));

  const chartData: MinutePoint[] = minuteRaw.map((m) => ({
    minute: m.minute.toISOString(),
    ok: Number(m.ok),
    err: Number(m.err),
  }));

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6" style={{ color: "var(--text)" }}>
        Все запуски
      </h1>

      <GlobalLogsChart data={chartData} />

      {idleCount > 0 && (
        <p className="text-sm mb-4" style={{ color: "var(--muted)" }}>
          {showIdle ? (
            <Link href="/logs" style={{ color: "var(--accent)" }}>Скрыть {idleCount} пустых проверок</Link>
          ) : (
            <>
              {idleCount} пустых проверок скрыто (агент не запускался, ошибок нет) ·{" "}
              <Link href="/logs?idle=1" style={{ color: "var(--accent)" }}>показать</Link>
            </>
          )}
        </p>
      )}

      {rows.length === 0 ? (
        <p style={{ color: "var(--muted)" }}>За сутки ни запусков агента, ни ошибок.</p>
      ) : (
        <RoutineLogsTable logs={rows} />
      )}
    </div>
  );
}
