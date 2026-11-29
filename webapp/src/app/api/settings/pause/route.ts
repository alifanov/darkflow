import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// Global pause of the autonomous loop. The worker picks it up from /api/projects/by-repo
// on its next tick (≤ 2 min); a run already in progress finishes.
export async function GET() {
  const s = await prisma.settings.findUnique({ where: { id: "global" }, select: { paused: true, pausedAt: true } });
  return NextResponse.json({ paused: s?.paused ?? false, pausedAt: s?.pausedAt ?? null });
}

export async function POST(req: NextRequest) {
  let body: { paused?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (typeof body.paused !== "boolean") {
    return NextResponse.json({ error: "paused must be a boolean" }, { status: 400 });
  }
  const data = { paused: body.paused, pausedAt: body.paused ? new Date() : null };
  const s = await prisma.settings.upsert({ where: { id: "global" }, update: data, create: { id: "global", ...data } });
  return NextResponse.json({ paused: s.paused, pausedAt: s.pausedAt });
}
