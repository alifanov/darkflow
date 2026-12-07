import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { Caller } from "@/lib/task-events";

// Number is per-project and human-facing ("#N"), so it's generated here rather
// than left to the caller. Retries on the rare unique-constraint race between
// two routines/the worker creating a task for the same project at once.
// The `created` event is written in the same insert (nested create).
export async function createWithNextNumber(
  projectId: string,
  data: Omit<Prisma.TaskUncheckedCreateInput, "projectId" | "number" | "events">,
  by: Caller,
  note?: string | null,
) {
  const status = data.status ?? "proposed";
  for (let attempt = 0; attempt < 5; attempt++) {
    const agg = await prisma.task.aggregate({ where: { projectId }, _max: { number: true } });
    const number = (agg._max.number ?? 0) + 1;
    try {
      return await prisma.task.create({
        data: {
          ...data,
          projectId,
          number,
          events: { create: { kind: "created", to: status, actor: by.actor, runId: by.runId, note: note ?? null } },
        },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && attempt < 4) continue;
      throw e;
    }
  }
  throw new Error("unreachable");
}
