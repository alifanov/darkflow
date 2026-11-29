import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// Profit history for the planner and retro (`df profit`): the last snapshot of each day,
// newest first. Snapshots are written on every worker sync, so one per day is the series.
export async function GET(req: NextRequest) {
  const repoUrl = req.nextUrl.searchParams.get("repoUrl");
  if (!repoUrl) return NextResponse.json({ error: "repoUrl is required" }, { status: 400 });
  const days = Math.min(Math.max(parseInt(req.nextUrl.searchParams.get("days") ?? "28", 10) || 28, 1), 365);

  const project = await prisma.project.findUnique({ where: { repoUrl }, select: { id: true } });
  if (!project) return NextResponse.json({ error: "project not found for repoUrl" }, { status: 404 });

  const rows = await prisma.analyticsSnapshot.findMany({
    where: { projectId: project.id, capturedAt: { gte: new Date(Date.now() - days * 86_400_000) } },
    orderBy: { capturedAt: "desc" },
    select: {
      capturedAt: true, revenue7d: true, adsSpend7d: true, otherSpend7d: true,
      fixedCosts7d: true, costUsd7d: true, profit7d: true, visitors7d: true,
    },
  });
  const byDay = new Map<string, (typeof rows)[number]>();
  for (const r of rows) {
    const day = r.capturedAt.toISOString().slice(0, 10);
    if (!byDay.has(day)) byDay.set(day, r); // rows are newest first → first seen = last of the day
  }
  return NextResponse.json([...byDay.entries()].map(([day, r]) => ({ day, ...r, capturedAt: undefined })));
}
