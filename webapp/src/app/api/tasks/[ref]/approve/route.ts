import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// Optional body {action: "reply" | "fix"}: approve and set what the worker does with an
// email-born task in one click (same as `df task set-action <n> <action>` + approve).
const ACTIONS = new Set(["reply", "fix"]);

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ ref: string }> }
) {
  try {
    const { ref: id } = await params;
    const body = await req.json().catch(() => ({}));
    const action = typeof body?.action === "string" && ACTIONS.has(body.action) ? body.action : undefined;
    const result = await prisma.task.updateMany({
      where: { id },
      // Approving overwrites needs-human — it is a status value now, so the
      // two can no longer disagree.
      data: { status: "approved", ...(action && { action }) },
    });
    if (result.count === 0) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("approve issue:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
