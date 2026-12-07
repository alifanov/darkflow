// One-time move of each project's docs/state/hypotheses.{json,md} into the DB (data-model-plan.md,
// phase B). Run after `prisma migrate deploy`:   cd webapp && node scripts/import-hypotheses.mjs [--dry]
//
// - hypotheses.json gives the structure (id, name, bet, stage, until, metric, closedAt); the markdown
//   is free-form, so its text for each ID (the table row or the ### section) is kept in `notes`.
// - stage "tracking" is not a bet: it becomes an Observation (kind signal, key legacy:<id>).
// - Tasks whose body says "Based on: H-…" get Task.hypothesisId.
// - A project that already has hypotheses in the DB is skipped, so a second run changes nothing.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const dry = process.argv.includes("--dry");
const prisma = new PrismaClient();

// Working copy, else the newest commit of the file on any branch (routines leave it uncommitted
// or on a task branch until the PR merges).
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

// The markdown text that belongs to one ID: its ### section, else every table row naming it.
function mdText(lines, id) {
  const esc = id.replace(/[-]/g, "\\-");
  const head = lines.findIndex((l) => new RegExp(`^###\\s+${esc}\\b`).test(l));
  if (head >= 0) {
    const end = lines.findIndex((l, i) => i > head && /^#{2,3}\s/.test(l));
    return lines.slice(head, end < 0 ? undefined : end).join("\n").trim();
  }
  return lines.filter((l) => new RegExp(`^\\|\\s*${esc}\\s*\\|`).test(l)).join("\n").trim();
}

const day = (s) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? new Date(s.slice(0, 10)) : null);
const STAGES = new Set(["testing", "measuring", "confirmed", "refuted", "abandoned"]);

for (const p of await prisma.project.findMany({ where: { localPath: { not: null } }, select: { id: true, name: true, localPath: true } })) {
  const json = read(p.localPath, "docs/state/hypotheses.json");
  if (!json) continue;
  if (await prisma.hypothesis.count({ where: { projectId: p.id } })) {
    console.log(`${p.name}: already imported — skipped`);
    continue;
  }
  const items = JSON.parse(json).items ?? [];
  const lines = (read(p.localPath, "docs/state/hypotheses.md") ?? "").split("\n");
  let hyps = 0, obs = 0, odd = [];
  for (const h of items) {
    const notes = [mdText(lines, h.id), h.evidence && `Evidence: ${h.evidence}`].filter(Boolean).join("\n\n").slice(0, 20000) || null;
    if (h.stage === "tracking") {
      obs++;
      if (!dry)
        await prisma.observation.create({
          data: {
            projectId: p.id, key: `legacy:${h.id}`, kind: "signal", title: (h.name || h.bet).slice(0, 300),
            sightings: { create: { source: "import", note: notes?.slice(0, 2000) ?? null } },
          },
        });
      continue;
    }
    if (!STAGES.has(h.stage)) odd.push(`${h.id}:${h.stage}`);
    hyps++;
    if (!dry)
      await prisma.hypothesis.create({
        data: {
          projectId: p.id, key: h.id, name: h.name ?? null, bet: h.bet, stage: STAGES.has(h.stage) ? h.stage : "abandoned",
          until: day(h.until), metric: h.metric ?? null, notes, closedAt: day(h.closedAt),
        },
      });
  }
  // Link tasks to their bet by the old "Based on: H-…" line.
  let linked = 0;
  const byKey = dry
    ? new Map(items.filter((h) => h.stage !== "tracking").map((h) => [h.id, h.id]))
    : new Map((await prisma.hypothesis.findMany({ where: { projectId: p.id }, select: { id: true, key: true } })).map((h) => [h.key, h.id]));
  for (const t of await prisma.task.findMany({ where: { projectId: p.id, body: { contains: "Based on" } }, select: { id: true, body: true } })) {
    const key = /Based on:[^\n]*?\b(H-[\w-]+)/i.exec(t.body)?.[1];
    if (key && byKey.has(key)) {
      linked++;
      if (!dry) await prisma.task.update({ where: { id: t.id }, data: { hypothesisId: byKey.get(key) } });
    }
  }
  console.log(`${p.name}: ${hyps} hypotheses, ${obs} tracking → observations, ${linked} tasks linked${odd.length ? `, unknown stage → abandoned: ${odd.join(" ")}` : ""}${dry ? " (dry run)" : ""}`);
}
await prisma.$disconnect();
