import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { Caller } from "@/lib/task-events";

// The number ("#N") comes from the database sequence — global across projects.
// The `created` event is written in the same insert (nested create).
export async function createWithNextNumber(
  projectId: string,
  data: Omit<Prisma.TaskUncheckedCreateInput, "projectId" | "number" | "legacyNumber" | "events">,
  by: Caller,
  note?: string | null,
) {
  const status = data.status ?? "proposed";
  return prisma.task.create({
    data: {
      ...data,
      projectId,
      events: { create: { kind: "created", to: status, actor: by.actor, runId: by.runId, note: note ?? null } },
    },
  });
}
