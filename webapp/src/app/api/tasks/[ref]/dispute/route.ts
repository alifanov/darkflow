import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { eventOp, OWNER } from "@/lib/task-events";

// «Не согласен» on a task the loop did without the owner. retro reads `disputed` as a case.
// ponytail: the flag stays until phase D of data-model-plan.md derives it from the event.
export async function POST(_req: NextRequest, { params }: { params: Promise<{ ref: string }> }) {
  const { ref: id } = await params;
  const t = await prisma.task.findUnique({ where: { id }, select: { id: true } });
  if (!t) return NextResponse.json({ error: "Task not found" }, { status: 404 });
  await prisma.$transaction([prisma.task.update({ where: { id }, data: { disputed: true } }), eventOp(id, "disputed", OWNER)]);
  return NextResponse.json({ ok: true });
}
