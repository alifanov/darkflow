import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hypothesisData } from "@/lib/hypotheses";

export const dynamic = "force-dynamic";

const find = (repoUrl: string, key: string) => prisma.hypothesis.findFirst({ where: { project: { repoUrl }, key } });

// `df hyp view H-012` — the bet with its tasks and the observations behind it.
export async function GET(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const repoUrl = req.nextUrl.searchParams.get("repoUrl");
  if (!repoUrl) return NextResponse.json({ error: "repoUrl is required" }, { status: 400 });
  const h = await prisma.hypothesis.findFirst({
    where: { project: { repoUrl }, key },
    include: {
      tasks: { select: { number: true, title: true, status: true, closedAt: true } },
      observations: { select: { key: true, title: true, _count: { select: { sightings: true } } } },
    },
  });
  return h ? NextResponse.json(h) : NextResponse.json({ error: "hypothesis not found" }, { status: 404 });
}

// `df hyp set H-012 --stage measuring --until …` / verdict (confirmed|refuted|abandoned stamps closedAt).
// notesAppend adds a dated line to notes instead of replacing them.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const repoUrl = req.nextUrl.searchParams.get("repoUrl");
  const b = await req.json().catch(() => null);
  if (!repoUrl || !b) return NextResponse.json({ error: "repoUrl and a JSON body are required" }, { status: 400 });
  const h = await find(repoUrl, key);
  if (!h) return NextResponse.json({ error: "hypothesis not found" }, { status: 404 });
  const parsed = hypothesisData(b);
  if ("error" in parsed) return NextResponse.json(parsed, { status: 400 });
  if (typeof b.notesAppend === "string" && b.notesAppend.trim())
    parsed.data.notes = [h.notes, `${new Date().toISOString().slice(0, 10)}: ${b.notesAppend.trim()}`].filter(Boolean).join("\n");
  const u = await prisma.hypothesis.update({ where: { id: h.id }, data: parsed.data });
  return NextResponse.json({ key: u.key, stage: u.stage, until: u.until, closedAt: u.closedAt });
}
