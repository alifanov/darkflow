import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ ref: string }> }
) {
  try {
    const { ref: id } = await params;
    const result = await prisma.task.updateMany({
      where: { id },
      data: { status: "closed", closedAt: new Date() },
    });
    if (result.count === 0) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("reject issue:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
