import { readFile } from "node:fs/promises";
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

async function readJson<T>(localPath: string | null, file: string): Promise<T | null> {
  if (!localPath) return null;
  try {
    return JSON.parse(await readFile(path.join(localPath, "docs/state", file), "utf8")) as T;
  } catch {
    return null; // not written yet, or mid-write — the page shows "no snapshot yet"
  }
}

export const readHypotheses = (localPath: string | null) => readJson<HypothesesSnapshot>(localPath, "hypotheses.json");
export const readTuning = (localPath: string | null) => readJson<TuningSnapshot>(localPath, "tuning.json");
