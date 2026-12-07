import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// «Не согласен» on a task the loop did without the owner. retro reads `disputed` as a case.
export async function POST(_req: NextRequest, { params }: { params: Promise<{ ref: string }> }) {
  const { ref: id } = await params;
  const r = await prisma.task.updateMany({ where: { id }, data: { disputed: true } });
  return r.count ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Task not found" }, { status: 404 });
}
