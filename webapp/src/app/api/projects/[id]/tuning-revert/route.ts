import { NextRequest, NextResponse } from "next/server";
import { revertTuning } from "@/lib/tuning";

// The owner clicked «Откатить» on a retro tuning change: the value goes straight back in the DB.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await req.json().catch(() => null);
  const c = typeof b?.changeId === "string" ? await revertTuning(b.changeId) : null;
  if (!c || c.projectId !== id) return NextResponse.json({ error: "change not found or already reverted" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
