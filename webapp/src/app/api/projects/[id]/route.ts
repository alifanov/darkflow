import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const project = await prisma.project.findUnique({ where: { id } });
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    await prisma.project.delete({ where: { id } });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("delete project:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

interface RoutinePatch {
  name: string;
  cron?: string | null;
  model?: string | null;
  engine?: string | null;
  enabled?: boolean;
  permissionMode?: string | null;
  // «Запустить сейчас»: stamp runRequestedAt; the worker runs it on its next tick.
  runNow?: boolean;
}

interface SettingsPatchBody {
  name?: string;
  slug?: string;
  domain?: string | null;
  stagingUrl?: string | null;
  localPath?: string | null;
  branch?: string;
  active?: boolean;
  language?: string;
  mergeStrategy?: string;
  minPriority?: string;
  modules?: string[];
  maxConcurrent?: number;
  fixedCostsMonthly?: number | null;
  revenueManualMonthly?: number | null;
  autoApproveWeekly?: number;
  observabilityTool?: string | null;
  observabilityUrl?: string | null;
  routines?: RoutinePatch[];
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  let body: SettingsPatchBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const project = await prisma.project.findUnique({ where: { id } });
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // Update scalar settings — only whitelisted fields
    await prisma.project.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.slug !== undefined && { slug: body.slug }),
        ...(body.domain !== undefined && { domain: body.domain }),
        ...(body.stagingUrl !== undefined && { stagingUrl: body.stagingUrl }),
        ...(body.localPath !== undefined && { localPath: body.localPath }),
        ...(body.branch !== undefined && { branch: body.branch }),
        ...(body.active !== undefined && { active: body.active }),
        ...(body.language !== undefined && { language: body.language }),
        ...(body.mergeStrategy !== undefined && { mergeStrategy: body.mergeStrategy }),
        ...(body.minPriority !== undefined && { minPriority: body.minPriority }),
        ...(body.modules !== undefined && { modules: body.modules }),
        ...(body.maxConcurrent !== undefined && { maxConcurrent: body.maxConcurrent }),
        ...(Number.isInteger(body.autoApproveWeekly) && (body.autoApproveWeekly as number) >= 0 && {
          autoApproveWeekly: body.autoApproveWeekly,
        }),
        ...(body.revenueManualMonthly !== undefined && {
          revenueManualMonthly:
            typeof body.revenueManualMonthly === "number" && body.revenueManualMonthly >= 0 ? body.revenueManualMonthly : null,
        }),
        ...(body.fixedCostsMonthly !== undefined && {
          fixedCostsMonthly:
            typeof body.fixedCostsMonthly === "number" && body.fixedCostsMonthly >= 0 ? body.fixedCostsMonthly : null,
        }),
        ...(body.observabilityTool !== undefined && { observabilityTool: body.observabilityTool }),
        ...(body.observabilityUrl !== undefined && { observabilityUrl: body.observabilityUrl }),
        settingsUpdatedAt: new Date(),
      },
    });

    // Upsert routine configs if provided
    if (body.routines !== undefined) {
      for (const r of body.routines) {
        await prisma.routineConfig.upsert({
          where: { projectId_name: { projectId: id, name: r.name } },
          create: {
            projectId: id,
            name: r.name,
            cron: r.cron ?? null,
            model: r.model ?? null,
            engine: r.engine ?? "claude",
            enabled: r.enabled ?? true,
            permissionMode: r.permissionMode ?? null,
            ...(r.runNow && { runRequestedAt: new Date() }),
          },
          update: {
            ...(r.runNow && { runRequestedAt: new Date() }),
            ...(r.cron !== undefined && { cron: r.cron }),
            ...(r.model !== undefined && { model: r.model }),
            ...(r.engine !== undefined && { engine: r.engine }),
            ...(r.enabled !== undefined && { enabled: r.enabled }),
            ...(r.permissionMode !== undefined && { permissionMode: r.permissionMode }),
          },
        });
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("patch project settings:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
