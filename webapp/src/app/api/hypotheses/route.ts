import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createHypothesis, hypothesisData } from "@/lib/hypotheses";
import { keyList } from "@/lib/observations";

export const dynamic = "force-dynamic";

// GET ?repoUrl&stage=…|open|all — `df hyp list`. open = testing + measuring.
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const repoUrl = sp.get("repoUrl");
  if (!repoUrl) return NextResponse.json({ error: "repoUrl is required" }, { status: 400 });
  const stage = sp.get("stage") ?? "all";
  const rows = await prisma.hypothesis.findMany({
    where: {
      project: { repoUrl },
      ...(stage === "open" ? { stage: { in: ["testing", "measuring"] } } : stage !== "all" ? { stage } : {}),
    },
    orderBy: { createdAt: "desc" },
    select: { key: true, name: true, bet: true, stage: true, until: true, metric: true, closedAt: true, tasks: { select: { number: true, status: true } } },
  });
  return NextResponse.json(rows);
}

// POST {repoUrl, bet, …fields, obs?: "k1,k2"} — `df hyp create`. The server gives the key;
// the observations behind the bet are linked and marked promoted.
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null);
  if (!b?.repoUrl || typeof b.bet !== "string" || !b.bet.trim()) return NextResponse.json({ error: "repoUrl and bet are required" }, { status: 400 });
  const project = await prisma.project.findUnique({ where: { repoUrl: b.repoUrl }, select: { id: true } });
  if (!project) return NextResponse.json({ error: "project not found for repoUrl" }, { status: 404 });
  const parsed = hypothesisData(b);
  if ("error" in parsed) return NextResponse.json(parsed, { status: 400 });
  const h = await createHypothesis(project.id, { ...(parsed.data as object), bet: b.bet.trim() });
  const obs = keyList(b.obs);
  if (obs.length)
    await prisma.observation.updateMany({ where: { projectId: project.id, key: { in: obs } }, data: { hypothesisId: h.id, status: "promoted" } });
  return NextResponse.json({ key: h.key, stage: h.stage });
}
