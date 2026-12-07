// "3 runs in a row": the current sighting plus every earlier run of the source routine, newest
// first, that also saw it — the first run that did not see it ends the streak (a clean run writes
// no sighting, so it breaks the streak by itself). No dependencies: tested by streak.test.ts.
export function streakOf(previousRuns: string[], seenRuns: Set<string>, currentRun: string | null): number {
  let n = 1;
  for (const run of previousRuns) {
    if (run === currentRun) continue; // the current run's own log may already be ingested
    if (!seenRuns.has(run)) break;
    n++;
  }
  return n;
}

export type Kind = "incident" | "defect" | "signal";
export type Decision = "file-task" | "linked" | "wait" | "candidate" | "promoted" | "dismissed";

// What the routine should do after reporting a sighting. `runs` is the project's obsRuns tuning
// (default 3); two sources on one day is fixed.
export function decide(o: {
  kind: Kind;
  status: string;
  task: { status: string } | null;
  hypothesis: boolean;
  streak: number;
  sources: number;
  runs?: number;
}): Decision {
  if (o.status === "dismissed") return "dismissed";
  if (o.kind !== "signal") return o.task && o.task.status !== "closed" ? "linked" : "file-task";
  if (o.hypothesis) return "promoted";
  return o.streak >= (o.runs ?? 3) || o.sources >= 2 ? "candidate" : "wait";
}
