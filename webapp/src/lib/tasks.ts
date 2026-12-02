import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

// Number is per-project and human-facing ("#N"), so it's generated here rather
// than left to the caller. Retries on the rare unique-constraint race between
// two routines/the worker creating a task for the same project at once.
export async function createWithNextNumber(projectId: string, data: Omit<Prisma.IssueUncheckedCreateInput, "projectId" | "number">) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const agg = await prisma.issue.aggregate({ where: { projectId }, _max: { number: true } });
    const number = (agg._max.number ?? 0) + 1;
    try {
      return await prisma.issue.create({ data: { ...data, projectId, number } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && attempt < 4) continue;
      throw e;
    }
  }
  throw new Error("unreachable");
}
