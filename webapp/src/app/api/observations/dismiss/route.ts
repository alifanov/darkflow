import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// POST {repoUrl, key, reason?} — `df obs dismiss`: noise. Later sightings are still recorded
// but answer "dismissed", so the routine does not file it again.
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null);
  if (!b?.repoUrl || !b.key) return NextResponse.json({ error: "repoUrl and key are required" }, { status: 400 });
  const r = await prisma.observation.updateMany({ where: { project: { repoUrl: b.repoUrl }, key: b.key }, data: { status: "dismissed" } });
  if (!r.count) return NextResponse.json({ error: "observation not found" }, { status: 404 });
  if (b.reason) {
    const o = await prisma.observation.findFirst({ where: { project: { repoUrl: b.repoUrl }, key: b.key }, select: { id: true } });
    await prisma.observationSighting.create({ data: { observationId: o!.id, source: "dismiss", note: String(b.reason).slice(0, 2000) } });
  }
  return NextResponse.json({ ok: true });
}
