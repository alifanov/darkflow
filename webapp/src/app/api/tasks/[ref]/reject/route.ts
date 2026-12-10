import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { OWNER, updateTask } from "@/lib/task-events";

// Same as close, but resolution "rejected": the owner turned the proposal down (retro counts these,
// metrics do not count it as shipped).
// The observations behind it become noise: a closed task otherwise reads as a regression and the
// next sighting would file the declined task again. One still covered by another open task stays.
export async function POST(_req: NextRequest, { params }: { params: Promise<{ ref: string }> }) {
  const { ref: id } = await params;
  const task = await updateTask({ id }, { status: "closed", resolution: "rejected" }, OWNER, "rejected");
  if (!task) return NextResponse.json({ error: "Task not found" }, { status: 404 });
  await prisma.observation.updateMany({ where: { tasks: { some: { id }, none: { status: { not: "closed" } } } }, data: { status: "dismissed" } });
  return NextResponse.json({ ok: true });
}
