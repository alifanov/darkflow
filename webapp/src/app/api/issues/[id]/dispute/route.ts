import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// «Не согласен» on a task the loop did without the owner. retro reads `disputed` as a case.
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await prisma.issue.updateMany({ where: { id }, data: { disputed: true } });
  return r.count ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Issue not found" }, { status: 404 });
}
