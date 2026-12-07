// One-time move of each project's docs/state/tuning.json into the DB (data-model-plan.md, phase C).
// Run after `prisma migrate deploy`:   cd webapp && node scripts/import-tuning.mjs [--dry]
// Values that differ from the defaults go to Project.tuning, the history to TuningChange. A project
// that already has tuning in the DB is skipped, so a second run changes nothing.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

// Keep in step with src/lib/tuning-params.ts (labels are how tuning.json names them).
const PARAMS = {
  obsRuns: ["Observation threshold, runs in a row", 3],
  funnelWindowDays: ["Funnel measurement window, days", 14],
  seoWindowDays: ["SEO measurement window, days", 28],
  minDataVisit: ["Minimum data: visit, signup", 100],
  minDataActivation: ["Minimum data: activation, checkout start", 30],
  minDataPayment: ["Minimum data: payment", 3],
  hypothesesInWork: ["Hypotheses in work at once (A/B and SEO; bottom of funnel always 1)", 3],
};
const byLabel = new Map(Object.entries(PARAMS).map(([k, [label]]) => [label, k]));

const dry = process.argv.includes("--dry");
const prisma = new PrismaClient();

function read(dir, rel) {
  try {
    return readFileSync(path.join(dir, rel), "utf8");
  } catch {}
  try {
    const sha = execFileSync("git", ["-C", dir, "log", "--all", "-1", "--format=%H", "--", rel], { encoding: "utf8" }).trim();
    return sha ? execFileSync("git", ["-C", dir, "show", `${sha}:${rel}`], { encoding: "utf8" }) : null;
  } catch {
    return null;
  }
}

for (const p of await prisma.project.findMany({ where: { localPath: { not: null } }, select: { id: true, name: true, localPath: true, tuning: true } })) {
  const json = read(p.localPath, "docs/state/tuning.json");
  if (!json) continue;
  if (p.tuning || (await prisma.tuningChange.count({ where: { projectId: p.id } }))) {
    console.log(`${p.name}: already imported — skipped`);
    continue;
  }
  const t = JSON.parse(json);
  const tuning = {}, unknown = [];
  for (const { name, value } of t.params ?? []) {
    const k = byLabel.get(name);
    if (!k) unknown.push(name);
    else if (Number(value) !== PARAMS[k][1]) tuning[k] = Number(value);
  }
  const history = (t.history ?? []).filter((h) => byLabel.has(h.param) && h.date);
  if (!dry) {
    if (Object.keys(tuning).length) await prisma.project.update({ where: { id: p.id }, data: { tuning } });
    for (const h of history)
      await prisma.tuningChange.create({
        data: { projectId: p.id, param: byLabel.get(h.param), from: Number(h.from), to: Number(h.to), why: h.why ?? "", watch: h.watch ?? null, actor: "routine:retro", at: new Date(h.date) },
      });
  }
  console.log(`${p.name}: ${JSON.stringify(tuning)}, ${history.length} changes${unknown.length ? `, unknown params skipped: ${unknown.join("; ")}` : ""}${dry ? " (dry run)" : ""}`);
}
await prisma.$disconnect();
