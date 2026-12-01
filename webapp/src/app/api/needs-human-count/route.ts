import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const count = await prisma.issue.count({
      // Everything waiting on the owner: a proposal to triage, or a stuck task.
      // Paused projects don't count: nothing there runs until the owner resumes them.
      where: { status: { in: ["proposed", "needs-human"] }, project: { active: true } },
    });
    return NextResponse.json({ count });
  } catch (err) {
    console.error("needs-human-count:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
