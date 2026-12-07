import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { KNOWN_ROUTINE_NAMES } from "@/lib/routines";

interface IngestAnalytics {
  usersTotal?: number;
  visitors7d?: number;
  revenue7d?: number;
  adsSpend7d?: number;
  otherSpend7d?: number;
  currency?: string;
}

// Accept only finite numbers — the snapshot comes from agent-written JSON, so a
// stray string or NaN must become null rather than crash the insert.
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const round2 = (v: number) => Math.round(v * 100) / 100;
const int = (v: unknown): number | null => {
  const n = num(v);
  return n == null ? null : Math.round(n);
};

interface IngestSecurity {
  openIssues: number;
  criticalOpen: number;
  status: string;
}

interface IngestArchitecture {
  openIssues: number;
  status: string;
}

interface IngestLog {
  routine: string;
  summary: string;
  output?: string;
  model?: string;
  costUsd?: number;
  totalTokens?: number;
  outcome?: string;
  runId?: string;
  timestamp?: string;
}

interface IngestRoutine {
  name: string;
  cron?: string | null;
  model?: string | null;
  engine?: string | null;
  enabled?: boolean;
  permissionMode?: string | null;
}

interface IngestCommit {
  sha: string;
  message: string;
  author: string;
  email?: string | null;
  committedAt: string;
  url?: string | null;
}

interface IngestAlert {
  key: string;
  title: string;
  severity?: string;
  details?: string | null;
}

interface IngestBody {
  repoUrl: string;
  name?: string;
  localPath?: string;
  domain?: string;
  branch?: string;
  language?: string;
  mergeStrategy?: string;
  modules?: string[];
  obsTool?: string;
  obsUrl?: string;
  darkflowVersion?: string;
  analytics?: IngestAnalytics;
  security?: IngestSecurity;
  architecture?: IngestArchitecture;
  logs?: IngestLog[];
  routines?: IngestRoutine[];
  commits?: IngestCommit[];
  alerts?: IngestAlert[];
}

export async function POST(req: NextRequest) {
  let body: IngestBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { repoUrl } = body;
  if (!repoUrl) {
    return NextResponse.json({ error: "repoUrl is required" }, { status: 400 });
  }

  const project = await prisma.project.upsert({
    where: { repoUrl },
    create: {
      repoUrl,
      name: body.name ?? repoUrl.split("/").pop() ?? repoUrl,
      // The global worker discovers projects by their localPath, so seed it on
      // first contact. After that the Web UI is the source of truth (see below).
      localPath: body.localPath?.trim() || null,
      domain: body.domain || null,
      branch: body.branch ?? "main",
      language: body.language ?? "English",
      mergeStrategy: body.mergeStrategy ?? "pr",
      modules: body.modules ?? [],
      obsTool: body.obsTool || null,
      obsUrl: body.obsUrl || null,
      darkflowVersion: body.darkflowVersion || null,
      lastSyncedAt: new Date(),
    },
    update: {
      // Settings fields (branch, language, mergeStrategy, modules) are intentionally
      // NOT updated here — the Web UI is the source of truth for settings after
      // initial seeding. Only operational fields are updated on each sync.
      darkflowVersion: body.darkflowVersion || undefined,
      lastSyncedAt: new Date(),
    },
  });

  // Backfill localPath when an install/sync supplies it but the stored value is
  // still empty (e.g. the project was first created by a worker sync before the
  // installer registered its path). A non-empty UI-set value always wins, so we
  // never overwrite one here.
  const incomingLocalPath = body.localPath?.trim();
  if (incomingLocalPath && !project.localPath) {
    await prisma.project.update({
      where: { id: project.id },
      data: { localPath: incomingLocalPath },
    });
  }

  if (body.analytics) {
    const a = body.analytics;
    // Owner-typed revenue replaces the worker's Polar number (either/or).
    const revenue7d =
      project.revenueManualMonthly != null ? round2((project.revenueManualMonthly * 7) / 30) : num(a.revenue7d);
    const adsSpend7d = num(a.adsSpend7d);
    const otherSpend7d = num(a.otherSpend7d);
    const fixedCosts7d =
      project.fixedCostsMonthly != null ? round2((project.fixedCostsMonthly * 7) / 30) : null;
    const cost = await prisma.routineLog.aggregate({
      where: { projectId: project.id, timestamp: { gte: new Date(Date.now() - 7 * 86_400_000) } },
      _sum: { costUsd: true },
    });
    const costUsd7d = cost._sum.costUsd != null ? round2(cost._sum.costUsd) : null;
    // ponytail: assumes every amount is USD; per-currency conversion when a non-USD project shows up.
    // A missing cost line is 0 (no ads, no one-off spend); missing revenue means profit is unknown.
    const profit7d =
      revenue7d != null
        ? round2(revenue7d - (adsSpend7d ?? 0) - (otherSpend7d ?? 0) - (fixedCosts7d ?? 0))
        : null;

    await prisma.analyticsSnapshot.create({
      data: {
        projectId: project.id,
        usersTotal: int(a.usersTotal),
        visitors7d: int(a.visitors7d),
        revenue7d,
        adsSpend7d,
        otherSpend7d,
        fixedCosts7d,
        costUsd7d,
        profit7d,
        currency: a.currency ?? "USD",
      },
    });
  }

  if (body.security) {
    // Whitelist known schema fields — the worker LLM sometimes emits extra
    // keys beyond the spec, and spreading raw JSON would crash the upsert.
    const security = {
      openIssues: body.security.openIssues ?? 0,
      criticalOpen: body.security.criticalOpen ?? 0,
      status: body.security.status ?? "ok",
    };
    await prisma.securityStatus.upsert({
      where: { projectId: project.id },
      create: { projectId: project.id, ...security },
      update: security,
    });
  }

  if (body.architecture) {
    // Whitelist known schema fields — the worker LLM sometimes emits extra
    // keys (e.g. lastReview, newIssues) beyond the spec, and spreading raw
    // JSON would crash the upsert.
    const architecture = {
      openIssues: body.architecture.openIssues ?? 0,
      status: body.architecture.status ?? "ok",
    };
    await prisma.architectureStatus.upsert({
      where: { projectId: project.id },
      create: { projectId: project.id, ...architecture },
      update: architecture,
    });
  }

  if (body.logs && body.logs.length > 0) {
    await prisma.routineLog.createMany({
      data: body.logs.map((l) => ({
        projectId: project.id,
        routine: l.routine,
        summary: l.summary,
        output: l.output ?? null,
        model: l.model ?? null,
        costUsd: l.costUsd ?? null,
        totalTokens: l.totalTokens ?? null,
        outcome: l.outcome ?? null,
        runId: l.runId ?? null,
        timestamp: l.timestamp ? new Date(l.timestamp) : new Date(),
      })),
    });
  }

  // A9: a dropped or renamed routine leaves its RoutineConfig row behind, and a
  // schedule that outlives its command has the worker firing `/darkflow:<gone>`
  // on cron forever. by-repo already filters them out on read; delete them here so
  // the Settings tab and the DB agree with the catalog too.
  await prisma.routineConfig.deleteMany({
    where: { projectId: project.id, name: { notIn: [...KNOWN_ROUTINE_NAMES] } },
  });

  if (body.routines !== undefined) {
    // Seed-only: only write routineConfigs if the project has none yet.
    // Once seeded, routine configs are managed exclusively via the Web UI Settings tab
    // so that user edits aren't clobbered on every worker sync.
    const existingCount = await prisma.routineConfig.count({ where: { projectId: project.id } });
    if (existingCount === 0 && body.routines.length > 0) {
      await prisma.routineConfig.createMany({
        data: body.routines.map((r) => ({
          projectId: project.id,
          name: r.name,
          cron: r.cron ?? null,
          model: r.model ?? null,
          engine: r.engine ?? "claude",
          enabled: r.enabled ?? true,
          permissionMode: r.permissionMode ?? null,
        })),
      });
    }
  }

  if (body.commits && body.commits.length > 0) {
    await prisma.commit.createMany({
      data: body.commits.map((c) => ({
        projectId: project.id,
        sha: c.sha,
        message: c.message,
        author: c.author,
        email: c.email ?? null,
        committedAt: new Date(c.committedAt),
        url: c.url ?? null,
      })),
      skipDuplicates: true,
    });
  }

  // A hypothesis past its testing/measuring date has missed its verdict — flagged from the DB
  // (the worker used to grep docs/state/hypotheses.md for this).
  if (body.alerts !== undefined) {
    const overdue = await prisma.hypothesis.findMany({
      where: { projectId: project.id, stage: { in: ["testing", "measuring"] }, until: { lt: new Date() } },
      orderBy: { until: "asc" },
      select: { key: true, stage: true, until: true },
    });
    if (overdue.length)
      body.alerts.push({
        key: "hypotheses-overdue",
        severity: "warning",
        title: "Hypotheses past their verdict date",
        details: `Past their verdict date: ${overdue.map((h) => `${h.key} (${h.stage}, due ${h.until!.toISOString().slice(0, 10)})`).join(", ")}. The owner audit gives the verdict on its next run (df hyp list --stage open).`,
      });
  }

  if (body.alerts !== undefined) {
    const incomingKeys = body.alerts.map((a) => a.key);
    await prisma.projectAlert.deleteMany({
      where: { projectId: project.id, key: { notIn: incomingKeys } },
    });
    for (const a of body.alerts) {
      await prisma.projectAlert.upsert({
        where: { projectId_key: { projectId: project.id, key: a.key } },
        create: {
          projectId: project.id,
          key: a.key,
          title: a.title,
          severity: a.severity ?? "warning",
          details: a.details ?? null,
        },
        update: {
          title: a.title,
          severity: a.severity ?? "warning",
          details: a.details ?? null,
        },
      });
    }
  }

  return NextResponse.json({ ok: true, projectId: project.id });
}
