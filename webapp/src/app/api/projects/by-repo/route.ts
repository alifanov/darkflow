import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { effectiveRoutines } from "@/lib/routines";
import { valuesOf } from "@/lib/tuning";

export async function GET(req: NextRequest) {
  const repoUrl = req.nextUrl.searchParams.get("repoUrl");
  if (!repoUrl) {
    return NextResponse.json({ error: "repoUrl is required" }, { status: 400 });
  }

  const project = await prisma.project.findUnique({
    where: { repoUrl },
    select: {
      id: true,
      tuning: true,
      name: true,
      slug: true,
      domain: true,
      stagingUrl: true,
      branch: true,
      active: true,
      language: true,
      mergeStrategy: true,
      minPriority: true,
      modules: true,
      maxConcurrent: true,
      observabilityTool: true,
      observabilityUrl: true,
      settingsUpdatedAt: true,
      routineConfigs: {
        orderBy: { name: "asc" },
        select: {
          name: true,
          cron: true,
          model: true,
          engine: true,
          enabled: true,
          permissionMode: true,
          runRequestedAt: true,
        },
      },
    },
  });

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }
  const settings = await prisma.settings.findUnique({ where: { id: "global" }, select: { paused: true } });

  // The catalog merged with the project's DB rows (effectiveRoutines): a newly-shipped
  // routine propagates without a manual Save, and orphaned rows are never emitted.
  // runRequestedAt goes out as epoch seconds (0 = none) — the worker compares it to the
  // routine's last run, so «Запустить сейчас» fires once on the next tick.
  const routines = effectiveRoutines(project.modules, project.routineConfigs).map(({ runRequestedAt, ...r }) => ({
    ...r,
    runRequestedAt: runRequestedAt ? Math.floor(runRequestedAt.getTime() / 1000) : 0,
  }));

  return NextResponse.json({
    id: project.id,
    name: project.name,
    slug: project.slug,
    domain: project.domain,
    stagingUrl: project.stagingUrl,
    branch: project.branch,
    active: project.active,
    language: project.language,
    mergeStrategy: project.mergeStrategy,
    minPriority: project.minPriority,
    modules: project.modules,
    maxConcurrent: project.maxConcurrent,
    observabilityTool: project.observabilityTool,
    observabilityUrl: project.observabilityUrl,
    settingsUpdatedAt: project.settingsUpdatedAt?.toISOString() ?? null,
    // Global pause switch — the worker skips every agent run and merge while true.
    globalPaused: settings?.paused ?? false,
    // Loop tuning (lib/tuning.ts): every parameter, defaults filled in — config.json .tuning.
    tuning: valuesOf(project.tuning),
    routines,
  });
}
