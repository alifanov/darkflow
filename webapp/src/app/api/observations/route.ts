import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { callerOf } from "@/lib/task-events";
import { AREAS, isArea, isKind, KINDS, recordSighting } from "@/lib/observations";

export const dynamic = "force-dynamic";

// GET ?repoUrl&status=open|promoted|dismissed|all&kind&area — what the project has seen (`df obs list`).
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const repoUrl = sp.get("repoUrl");
  if (!repoUrl) return NextResponse.json({ error: "repoUrl is required" }, { status: 400 });
  const status = sp.get("status") ?? "open";
  const kind = sp.get("kind");
  const area = sp.get("area");
  const rows = await prisma.observation.findMany({
    where: { project: { repoUrl }, ...(status !== "all" && { status }), ...(kind && { kind }), ...(area && { area }) },
    orderBy: { lastSeen: "desc" },
    select: {
      key: true, kind: true, area: true, title: true, status: true, createdAt: true, lastSeen: true,
      tasks: { orderBy: { number: "desc" }, select: { number: true, status: true } },
      hypothesis: { select: { key: true, stage: true } },
      _count: { select: { sightings: true } },
      sightings: { orderBy: { at: "desc" }, take: 3, select: { source: true, note: true, at: true } },
    },
  });
  // `task` (the newest) keeps df builds older than 4.90 printing the link.
  return NextResponse.json(rows.map((r) => ({ ...r, task: r.tasks[0] ?? null })));
}

// POST {repoUrl, key, kind, title, note?, source?, area?} — `df obs seen`: one sighting + what to do next.
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null);
  if (!b?.repoUrl || !b.key || !b.title) return NextResponse.json({ error: "repoUrl, key and title are required" }, { status: 400 });
  if (!isKind(b.kind)) return NextResponse.json({ error: `kind must be one of: ${KINDS.join(", ")}` }, { status: 400 });
  if (b.area != null && !isArea(b.area)) return NextResponse.json({ error: `area must be one of: ${AREAS.join(", ")}` }, { status: 400 });
  const project = await prisma.project.findUnique({ where: { repoUrl: b.repoUrl }, select: { id: true } });
  if (!project) return NextResponse.json({ error: "project not found for repoUrl" }, { status: 404 });
  const r = await recordSighting(
    project.id,
    { key: String(b.key).trim().slice(0, 200), kind: b.kind, title: String(b.title).slice(0, 300), note: b.note, source: b.source, area: b.area ?? undefined },
    callerOf(req),
  );
  return NextResponse.json(r);
}
