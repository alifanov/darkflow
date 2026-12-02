// Canonical Dark Flow routine catalog — the single source of truth for which
// routines exist. Imported by the Web UI (routines tab, routine editor) AND by the
// /api/projects/by-repo endpoint that serves each project's effective schedule.
//
// IMPORTANT: when a routine is removed from Dark Flow, delete it here. The
// by-repo endpoint filters project RoutineConfig rows against KNOWN_ROUTINE_NAMES
// so that orphaned DB rows (left over from a removed routine) are never served
// to the worker. Without that filter a removed routine keeps shipping an
// `enabled: true` entry whose command file no longer exists, which bricks
// the worker's preflight check on every existing install.

export interface RoutineDef {
  name: string;
  defaultCron: string;
  defaultModel: string;
  module: string | null; // null = core (fix-issues, security-audit, etc.)
  label: string; // human-readable description
  claudeOnly?: boolean; // command body depends on a Claude-only skill
}

export const ALL_ROUTINES: RoutineDef[] = [
  // Core — always-on, no optional module
  { name: "fix-issues",          defaultCron: "0 * * * *",   defaultModel: "sonnet", module: null,               label: "Pick up approved issues → fix → PR (merge strategy pr) or push (direct)" },
  // Independent reviewer (phase 3 of the autonomous loop). Run by the worker itself, like
  // ci-watch: it only acts on `in-review` tasks of `mergeStrategy=pr` projects, checks the PR
  // diff against the task's acceptance criteria with Codex (another vendor), and the WORKER
  // merges on pass. Model = the Codex model; fallback is Claude Opus.
  // Phase 5 of the autonomous loop. retro (Sun) runs before the planner (Mon, after the Monday
  // audits) so its new candidates and tuning land in the same week's plan.
  { name: "retro",               defaultCron: "0 18 * * 0",   defaultModel: "opus",   module: null,          label: "Weekly retro of the loop: metrics, repeated failures → proposed rule changes, 1 tuning param (Sun)" },
  { name: "plan-hypotheses",     defaultCron: "0 12 * * 1",   defaultModel: "opus",   module: "analytics",   label: "Weekly planner: last week's verdicts vs profit → bottleneck → ≤3 ranked hypotheses (Mon)" },
  { name: "verify-task",         defaultCron: "*/15 * * * *", defaultModel: "gpt-6.2-sol", module: null,         label: "Review in-review PRs against acceptance criteria (Codex) → worker merges on pass (every 15 min)" },
  // Absorbed vulnerability-check (C1): the Dependabot / code-scanning pull is now
  // the first step of the weekly review. Cost: an advisory can sit up to 7 days.
  { name: "security-audit",      defaultCron: "0 3 * * 0",   defaultModel: "opus",   module: null,               label: "Full security review + Dependabot / code scanning (weekly)", claudeOnly: true },
  { name: "build-optimization",  defaultCron: "0 4 * * 0",   defaultModel: "opus",   module: null,               label: "Build + deploy pipeline audit (weekly)" },
  { name: "uptime-check",        defaultCron: "0 */4 * * *", defaultModel: "sonnet", module: null,               label: "DNS + HTTP + page-load check → critical issue if down (every 4h)" },
  { name: "web-vitals",          defaultCron: "0 6 * * 1",   defaultModel: "sonnet", module: null,               label: "Core Web Vitals via local Lighthouse → issue if a metric is poor (weekly Mon)" },
  // Core, and deliberately NOT behind the ci-gate module: ci-watch is pure bash
  // with no agent and no external setup beyond `gh`, so there is nothing to opt
  // into. The module used to gate the self-hosted CI runner, which is gone.
  { name: "ci-watch",            defaultCron: "*/30 * * * *", defaultModel: "sonnet", module: null,              label: "Red / stuck CI + local lint & test → source:ci task (every 30 min, no agent)" },
  // Same shape as ci-watch: pure bookkeeping, so it runs in the worker in bash
  // rather than as two agent routines (H). Stuck tasks, stuck HEAD, worktrees.
  { name: "housekeeping",        defaultCron: "0 5 * * *",    defaultModel: "sonnet", module: null,              label: "Stuck tasks + stuck HEAD + worktree/branch cleanup (daily, no agent)" },
  // Optional modules
  { name: "fix-ci-issue",             defaultCron: "*/15 * * * *", defaultModel: "sonnet", module: "ci-gate",         label: "Pick up source:ci failures → fix → retry up to 3× (every 15 min)" },
  { name: "analytics-review",         defaultCron: "0 8 * * 1",   defaultModel: "sonnet", module: "analytics",        label: "Funnel WoW + commits + hypotheses → tasks (weekly Mon; the worker refreshes revenue daily)" },
  { name: "observability-check",      defaultCron: "30 8 * * *",  defaultModel: "sonnet", module: "observability",    label: "Errors / latency → issues (daily)" },
  // Renamed from `gsc-check` in 4.35.0 — the routine always was a full SEO audit
  // with GSC as its data half; the old name hid that. Module key stays `gsc`: it is
  // internal, and renaming it would invalidate every stored module list.
  { name: "seo-check",                defaultCron: "0 8 * * 1",   defaultModel: "sonnet", module: "gsc",              label: "SEO audit + Search Console (weekly Mon)" },
  { name: "ads-review",               defaultCron: "0 9 * * 1",   defaultModel: "sonnet", module: "ads",              label: "Paid ads performance (weekly Mon)" },
  { name: "coolify-check-deployment", defaultCron: "0 9 * * *",   defaultModel: "sonnet", module: "coolify",          label: "Deployment status (daily)" },
  // Absorbed code-health (C2): the fallow step is optional inside the review — it
  // only covers TS/JS, the rest of the analysis does not.
  { name: "architecture-review",      defaultCron: "0 2 * * 0",   defaultModel: "opus",   module: "arch-review",      label: "Architecture + code-health audit (weekly)", claudeOnly: true },
  { name: "mailbox-check",            defaultCron: "0 10 * * *",  defaultModel: "sonnet", module: "mailbox",          label: "IMAP inbox → issues (daily)" },
  { name: "docs-audit",               defaultCron: "0 5 * * 0",   defaultModel: "opus",   module: "docs-audit",       label: "Docs ↔ code drift (weekly)" },
  // Three design commands merged into two (C4): visual quality vs. real flows.
  { name: "check-design",             defaultCron: "0 10 * * 6",  defaultModel: "opus",   module: "impeccable",       label: "Visual design quality audit (weekly Sat)", claudeOnly: true },
  { name: "check-ux",                 defaultCron: "0 11 * * 6",  defaultModel: "opus",   module: "impeccable",       label: "Walk key flows in a real browser, mobile + desktop (weekly Sat)", claudeOnly: true },
];

// Deliberately NOT here: `checklist-review`. It is a manual command, run by hand
// from a project (`/darkflow:checklist-review [group]`), never on a schedule.
// The catalog is only for scheduled routines — a name listed here gets a cron, a
// model and a worker dispatch. Adding it would put a weekly agent run on every
// project that enables the module, which is not what it is for.

// Set of every routine name Dark Flow still ships. RoutineConfig rows whose name
// is absent from it are orphans — a schedule that outlived its command (A9) — and
// get deleted on the next /api/ingest sync.
export const KNOWN_ROUTINE_NAMES = new Set(ALL_ROUTINES.map((r) => r.name));

// Short Russian descriptions for the Web UI (the catalog `label` stays the English source).
export const ROUTINE_LABEL_RU: Record<string, string> = {
  "fix-issues": "берёт одобренную задачу, делает PR",
  "verify-task": "ревью PR по критериям, мерж",
  "ci-watch": "следит за CI",
  "fix-ci-issue": "чинит упавший CI",
  "uptime-check": "сайт жив?",
  housekeeping: "уборка веток и зависших задач",
  "observability-check": "ошибки и скорость",
  "coolify-check-deployment": "прошёл ли деплой",
  "mailbox-check": "разбор почты",
  "web-vitals": "скорость страниц",
  "analytics-review": "воронка и гипотезы",
  "seo-check": "SEO и Search Console",
  "ads-review": "реклама",
  "plan-hypotheses": "выбор ставок на неделю",
  "check-design": "аудит дизайна",
  "check-ux": "сценарии в браузере",
  "security-audit": "безопасность",
  retro: "разбор цикла",
  "architecture-review": "архитектура кода",
  "build-optimization": "сборка и деплой",
  "docs-audit": "документация",
};

export interface EffectiveRoutine {
  name: string;
  cron: string;
  model: string;
  engine: string;
  enabled: boolean;
  permissionMode: string | null;
  runRequestedAt: Date | null;
}

// The schedule the worker actually runs: the catalog merged with the project's DB rows.
// Core routines default on; module routines default on only when their module is active.
// A DB row always wins. Shared by /api/projects/by-repo (the worker) and the Web UI.
export function effectiveRoutines(
  modules: string[],
  rows: { name: string; cron: string | null; model: string | null; engine: string | null; enabled: boolean; permissionMode: string | null; runRequestedAt?: Date | null }[],
): EffectiveRoutine[] {
  const byName = new Map(rows.map((r) => [r.name, r]));
  return ALL_ROUTINES.map((def) => {
    const row = byName.get(def.name);
    return {
      name: def.name,
      cron: row?.cron ?? def.defaultCron,
      model: row?.model ?? def.defaultModel,
      engine: row?.engine ?? "claude",
      enabled: row ? row.enabled : def.module ? modules.includes(def.module) : true,
      permissionMode: row?.permissionMode ?? null,
      runRequestedAt: row?.runRequestedAt ?? null,
    };
  });
}

// The modules a project keeps after `name` is switched on/off: a module stays active while any
// of its routines is enabled. Sent with every routine toggle so `modules` never drifts.
export function modulesWith(routines: { name: string; enabled: boolean }[], name: string, enabled: boolean): string[] {
  const mods = new Set<string>();
  for (const r of routines) {
    const def = ALL_ROUTINES.find((d) => d.name === r.name);
    if (def?.module && (r.name === name ? enabled : r.enabled)) mods.add(def.module);
  }
  return [...mods];
}

// A run's log summary in owner words. The worker writes English one-liners; the common shapes get
// a Russian phrase, anything else passes through unchanged.
// ponytail: regex table over known worker strings; extend it when a new summary shape shows up.
const SUMMARY_RU: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/exit:\s*(\d+)/, (m) => `Упал с ошибкой (код ${m[1]})`],
  [/^ran observability-check — ok/, () => "Проверил ошибки и нагрузку"],
  [/^ran uptime-check — ok|^uptime ok/, () => "Сайт отвечает"],
  [/^ran [\w-]+ — ok/, () => "Прогон завершён"],
  [/^ci ok/, () => "CI зелёный"],
  [/^skipped [\w-]+ — no approved tasks/, () => "Нечего брать: одобренных задач нет"],
  [/^verify-task — no in-review tasks/, () => "Нечего проверять"],
  [/^verify-task — #(\d+): pass → merged/, (m) => `Ревью #${m[1]} прошло — смержено`],
  [/^verify-task — #(\d+): fail .*→ approved/, (m) => `Ревью #${m[1]} не прошло — агент переделает`],
  [/^verify-task — #(\d+): .*→ needs-human/, (m) => `Ревью #${m[1]} не прошло — нужен ты`],
  [/^reviewed #(\d+)/, (m) => `Проверил #${m[1]}`],
  [/^no new mail/, () => "Новых писем нет"],
  [/^sent (\d+) repl\w*\(?\w*\)?, (\d+) new email/, (m) => `Ответов отправлено: ${m[1]}, новых писем: ${m[2]}`],
  [/^nothing to clean up/, () => "Убирать нечего"],
];
export function summaryRu(summary: string): string {
  for (const [re, fn] of SUMMARY_RU) {
    const m = summary.match(re);
    if (m) return fn(m);
  }
  return summary;
}
