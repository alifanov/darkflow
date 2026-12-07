import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createWithNextNumber } from "@/lib/tasks";
import { eventOp, OWNER } from "@/lib/task-events";

// «Откатить» a task the loop shipped without the owner: an approved task for fix-issues to
// revert the change. The owner's click is the decision, so no gate waits on it.
export async function POST(_req: NextRequest, { params }: { params: Promise<{ ref: string }> }) {
  const { ref: id } = await params;
  const t = await prisma.task.findUnique({
    where: { id },
    select: { projectId: true, number: true, title: true, prUrl: true, project: { select: { language: true } } },
  });
  if (!t) return NextResponse.json({ error: "Task not found" }, { status: 404 });
  const ru = t.project.language === "Russian";
  const title = ru ? `Откатить #${t.number}: ${t.title}` : `Revert #${t.number}: ${t.title}`;
  const body = ru
    ? `## Problem\n\nВладелец откатил изменение задачи #${t.number}, сделанной без его участия.\n\n## Plan\n\nНайти PR/коммиты задачи #${t.number} (${t.prUrl ?? `\`git log --grep "#${t.number}"\`, ссылки в её комментариях`}) и откатить их через \`git revert\`. Сопутствующие правки docs/state — тоже вернуть.\n\n## Acceptance criteria\n\n- [ ] Изменения #${t.number} откачены revert-коммитом, история не переписана\n- [ ] Сборка и тесты зелёные\n- [ ] В #${t.number} комментарий со ссылкой на откат`
    : `## Problem\n\nThe owner reverted task #${t.number}, which the loop shipped on its own.\n\n## Plan\n\nFind the PR/commits of #${t.number} (${t.prUrl ?? `\`git log --grep "#${t.number}"\`, links in its comments`}) and undo them with \`git revert\`, including any docs/state edits that came with it.\n\n## Acceptance criteria\n\n- [ ] #${t.number}'s changes are reverted by a revert commit, history not rewritten\n- [ ] Build and tests are green\n- [ ] #${t.number} has a comment linking the revert`;

  const task = await createWithNextNumber(t.projectId, {
    title, body, status: "approved", priority: "high", source: "owner", createdAt: new Date(),
  }, OWNER, `revert of #${t.number}`);
  // ponytail: `disputed` stays until phase D of data-model-plan.md derives it from the events.
  await prisma.$transaction([
    prisma.task.update({ where: { id }, data: { disputed: true } }),
    eventOp(id, "reverted", OWNER, { note: `#${task.number}` }),
  ]);
  return NextResponse.json({ number: task.number });
}
