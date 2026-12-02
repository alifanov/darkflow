import { readFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";

// JSON snapshots the routines write next to the markdown ledgers in a project's checkout
// (docs/state/hypotheses.json, docs/state/tuning.json). The markdown stays the source of
// truth for agents; the Web UI reads only these. Format: templates/docs/agent-workflow.md →
// "Snapshots for the Web UI".

export type Stage = "tracking" | "testing" | "measuring" | "confirmed" | "refuted" | "abandoned";
export type Hypothesis = {
  id: string;
  name?: string | null; // 2–4 word label for the Week board; older snapshots lack it
  bet: string;
  stage: Stage;
  evidence?: string | null; // "2/3" while tracking
  metric?: string | null;
  until?: string | null; // YYYY-MM-DD — testing/measuring deadline
  closedAt?: string | null; // YYYY-MM-DD — verdict date
};
export type HypothesesSnapshot = { updatedAt: string; items: Hypothesis[] };

export type TuningChange = { date: string; param: string; from: string; to: string; why: string; watch?: string };
export type TuningSnapshot = {
  updatedAt: string;
  params: { name: string; value: string; bounds: string }[];
  history: TuningChange[];
};

const run = promisify(execFile);
const parse = <T>(s: string): T | null => {
  try {
    return JSON.parse(s) as T;
  } catch {
    return null; // mid-write or not JSON
  }
};

// The snapshot sits in the working copy only until fix-issues sweeps it into a task branch; after
// the checkout moves on it lives in that branch's commit until the PR merges. So read both the
// working-copy file and the newest commit of it on any branch, and keep the fresher `updatedAt`.
async function readJson<T extends { updatedAt: string }>(localPath: string | null, file: string): Promise<T | null> {
  if (!localPath) return null;
  const rel = `docs/state/${file}`;
  const fromDisk = await readFile(path.join(localPath, rel), "utf8").then(parse<T>, () => null);
  let fromGit: T | null = null;
  try {
    const sha = (await run("git", ["-C", localPath, "log", "--all", "-1", "--format=%H", "--", rel])).stdout.trim();
    if (sha) fromGit = parse<T>((await run("git", ["-C", localPath, "show", `${sha}:${rel}`])).stdout);
  } catch {
    // not a git checkout — the working copy is all there is
  }
  if (!fromDisk || !fromGit) return fromDisk ?? fromGit;
  return fromGit.updatedAt > fromDisk.updatedAt ? fromGit : fromDisk;
}

export const readHypotheses = (localPath: string | null) => readJson<HypothesesSnapshot>(localPath, "hypotheses.json");
export const readTuning = (localPath: string | null) => readJson<TuningSnapshot>(localPath, "tuning.json");
