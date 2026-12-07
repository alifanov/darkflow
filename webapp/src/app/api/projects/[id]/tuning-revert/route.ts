import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createWithNextNumber } from "@/lib/tasks";
import { OWNER } from "@/lib/task-events";

// The owner clicked «Откатить» on a retro tuning change. That click IS the gate-5 decision
// (system rules), so the task goes straight to `approved` — fix-issues edits tuning.md.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await req.json().catch(() => null);
  const str = (v: unknown) => (typeof v === "string" && v.trim() && v.length <= 300 ? v.trim() : null);
  const param = str(b?.param), from = str(b?.from), to = str(b?.to), date = str(b?.date);
  if (!param || !from || !to || !date) return NextResponse.json({ error: "param, from, to, date required" }, { status: 400 });

  const project = await prisma.project.findUnique({ where: { id }, select: { language: true } });
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const ru = project.language === "Russian";
  const title = ru ? `Откатить настройку «${param}»: ${to} → ${from}` : `Revert tuning "${param}": ${to} → ${from}`;
  const body = ru
    ? `## Problem\n\nВладелец откатил изменение retro от ${date}: «${param}» ${from} → ${to}.\n\n## Plan\n\nВ \`docs/state/tuning.md\` вернуть значение ${from}, добавить строку в History (причина: «откат владельцем из Web UI»), переписать \`docs/state/tuning.json\`.\n\n## Acceptance criteria\n\n- [ ] В таблице \`tuning.md\` у «${param}» значение ${from}\n- [ ] В History есть строка отката с сегодняшней датой\n- [ ] \`tuning.json\` совпадает с \`tuning.md\``
    : `## Problem\n\nThe owner reverted the retro change of ${date}: "${param}" ${from} → ${to}.\n\n## Plan\n\nIn \`docs/state/tuning.md\` set the value back to ${from}, add a History row (reason: "reverted by the owner from the Web UI"), rewrite \`docs/state/tuning.json\`.\n\n## Acceptance criteria\n\n- [ ] "${param}" is ${from} in the \`tuning.md\` table\n- [ ] History has the revert row dated today\n- [ ] \`tuning.json\` matches \`tuning.md\``;

  const task = await createWithNextNumber(id, {
    title, body, status: "approved", priority: "medium", source: "owner", gate: "system-rules", createdAt: new Date(),
  }, OWNER);
  return NextResponse.json({ number: task.number });
}
