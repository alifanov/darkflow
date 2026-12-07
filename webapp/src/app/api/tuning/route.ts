import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { callerOf } from "@/lib/task-events";
import { PARAMS, isParam, setTuning, valuesOf } from "@/lib/tuning";

export const dynamic = "force-dynamic";

// GET ?repoUrl — `df tuning`: every parameter with its value, default and bounds, plus the history.
export async function GET(req: NextRequest) {
  const repoUrl = req.nextUrl.searchParams.get("repoUrl");
  if (!repoUrl) return NextResponse.json({ error: "repoUrl is required" }, { status: 400 });
  const project = await prisma.project.findUnique({
    where: { repoUrl },
    select: { tuning: true, tuningChanges: { orderBy: { at: "desc" }, take: 20 } },
  });
  if (!project) return NextResponse.json({ error: "project not found for repoUrl" }, { status: 404 });
  const values = valuesOf(project.tuning);
  return NextResponse.json({
    params: Object.entries(PARAMS).map(([name, p]) => ({ name, label: p.label, value: values[name as keyof typeof PARAMS], default: p.def, min: p.min, max: p.max })),
    history: project.tuningChanges,
  });
}

// POST {repoUrl, param, value, why, watch?} — `df tuning set`. Bounds and «one change a week» are
// checked here, not left to the prompt.
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null);
  if (!b?.repoUrl || !isParam(b.param) || typeof b.why !== "string" || !b.why.trim())
    return NextResponse.json({ error: `repoUrl, why and param (${Object.keys(PARAMS).join(", ")}) are required` }, { status: 400 });
  const project = await prisma.project.findUnique({ where: { repoUrl: b.repoUrl }, select: { id: true } });
  if (!project) return NextResponse.json({ error: "project not found for repoUrl" }, { status: 404 });
  const r = await setTuning(project.id, b.param, Number(b.value), b.why.trim(), typeof b.watch === "string" ? b.watch.trim() || null : null, callerOf(req));
  return "error" in r ? NextResponse.json(r, { status: 409 }) : NextResponse.json({ ok: true, from: r.change.from, to: r.change.to });
}
