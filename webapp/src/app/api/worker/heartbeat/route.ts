import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// RoutineLog retention: runs older than 90 days (the longest window anything reads — /usage) go,
// except each routine's last 10 runs (streaks of rare routines) and runs a TaskEvent or an
// ObservationSighting points at. Weekly, piggybacked on the worker's heartbeat.
// ponytail: in-memory timer — a webapp restart purges once more, harmless.
let lastPurge = 0;
const purgeRoutineLogs = () =>
  prisma.$executeRaw`
    DELETE FROM "RoutineLog" WHERE id IN (
      SELECT id FROM (
        SELECT id, "timestamp", "runId",
               row_number() OVER (PARTITION BY "projectId", routine ORDER BY "timestamp" DESC) AS rn
        FROM "RoutineLog"
      ) r
      WHERE rn > 10 AND "timestamp" < now() - interval '90 days'
        AND (r."runId" IS NULL OR (
          NOT EXISTS (SELECT 1 FROM "TaskEvent" e WHERE e."runId" = r."runId")
          AND NOT EXISTS (SELECT 1 FROM "ObservationSighting" s WHERE s."runId" = r."runId")))
    )`;

export async function POST(req: NextRequest) {
  let body: { repoUrl?: string; status?: string; routine?: string | null; name?: string; darkflowVersion?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { repoUrl, status, routine, name, darkflowVersion } = body;
  if (!repoUrl || !status) {
    return NextResponse.json({ error: "repoUrl and status required" }, { status: 400 });
  }

  // Auto-register project on first heartbeat so the worker doesn't need a
  // prior install/update run to appear in the UI.
  const project = await prisma.project.upsert({
    where: { repoUrl },
    create: {
      repoUrl,
      name: name ?? repoUrl.split("/").pop() ?? repoUrl,
      darkflowVersion: darkflowVersion || null,
    },
    update: {
      ...(darkflowVersion ? { darkflowVersion } : {}),
    },
  });

  // There is a single global worker, so its liveness + version are machine-level.
  // Mirror them onto the global Settings row on every heartbeat — this drives the
  // dashboard's one-and-only worker/version indicator. workerRoutine reflects what
  // it's doing right now, cleared when the worker reports anything but "running".
  const workerRoutine = status === "running" ? routine ?? null : null;
  await prisma.settings.upsert({
    where: { id: "global" },
    create: {
      id: "global",
      workerVersion: darkflowVersion || null,
      workerLastSeen: new Date(),
      workerRoutine,
    },
    update: {
      ...(darkflowVersion ? { workerVersion: darkflowVersion } : {}),
      workerLastSeen: new Date(),
      workerRoutine,
    },
  });

  if (Date.now() - lastPurge > 7 * 86_400_000) {
    lastPurge = Date.now();
    void purgeRoutineLogs()
      .then((n) => n && console.log(`routine-log retention: deleted ${n} rows`))
      .catch((e) => console.error("routine-log retention failed", e));
  }

  return NextResponse.json({ ok: true });
}
