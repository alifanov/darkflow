---
description: Architecture + code-health audit — module boundaries, then fallow on TS/JS — and a task per finding.
allowed-tools: Bash, Read, Write, Edit, Glob, Grep
---

Weekly structural pass, in two parts. The **review** reads the codebase for module boundaries,
coupling and layering — it works on any language. The **fallow step** adds deterministic
TS/JS findings (dead code, duplication, cycles, complexity) on top; it is optional precisely
because it only covers TS/JS while the rest of the review does not.

**Proposal-only.** It identifies problems and files tasks. It changes nothing itself — that is
a human / `fix-issues` decision.

## Step 1 — Read project config

Load the project config (contract in `.darkflow.d/claude.md` → *Project config*). Uses: `language`.

## Step 2 — Architecture review

/improve-codebase-architecture

## Step 3 — Code health (TS/JS only — skip otherwise)

Skip this step unless the project is TypeScript/JavaScript (`package.json` plus `tsconfig.json`
or `.ts`/`.tsx`/`.js` files). A Python or Go repo goes straight to Step 4 with the review's
findings alone — that is a normal outcome, not a degraded run, and it needs no note anywhere.

The **fallow skill** (`~/.claude/skills/fallow`) teaches the exact commands, flags, JSON shape
and gotchas — follow it. The entry point is the aggregated audit:

```bash
npx fallow audit --json
```

If `npx fallow` is unavailable, `cargo install fallow-cli` once, or skip the step. **Never guess
findings** — this half is only worth running while it stays deterministic.

Collect at minimum: dead code (unused exports, files, unreachable code) · duplication ·
circular dependencies and boundary violations · complexity hotspots · dependency hygiene.

Read the `actions` array; each finding carries an `auto_fixable` flag. **`auto_fixable` does not
mean "safe to delete"** — that judgement is Step 4.

## Step 4 — Triage (never trust the tool blindly)

fallow is deterministic but context-blind, and the review can over-reach. Filter first:

- **Dead code that is actually live:** public API surface (`exports`/`main`/`types`), framework
  entry points (`page.tsx`, `route.ts`, `layout.tsx`, `app/**`, `pages/**`), dynamically
  referenced symbols (string-keyed lookups, DI, reflection), test fixtures, generated files,
  type-only re-exports consumed downstream. The skill's gotchas reference has the full list.
- **Duplication that is intentional:** generated code, vendored snapshots, deliberately
  decoupled copies. Propose extraction only when the blocks are genuinely the same concern.
- **Complexity that is inherent:** a parser or a state machine is legitimately complex. Propose a
  refactor only where the complexity is accidental *and* the file changes often (cross-check
  `git log` churn).
- **Style preferences are not findings.** Actionable structural problems only.

Rank survivors by **impact** × **confidence**.

Then dedupe by observation — shared across routines, so a leaky module boundary seen by this audit and a security one lands once:

**Observation first.** Run `~/.darkflow/df obs list` once, then per finding `~/.darkflow/df obs seen <key> --kind <incident|defect|signal> --title "<title>" --note "<number / evidence>"` (reuse an existing key). Key: `arch:<module> <smell>`. A concrete bug (import cycle that breaks the build, a real mislayering with a failure) is a `defect`; dead code, duplication and style-level smells are a `signal`. Act on the printed decision per `docs/agent-workflow.md` → *Observations*: only `file-task` files; a `signal` `candidate` is filed as below; add `--obs <key>` to `df task create`.

## Step 5 — File tasks

One task per significant, independent, high-confidence finding. Group trivially related items
("Remove 4 unused exports in `src/lib/`" → one task).

- `--source arch-review`, `--status` by the rule below
- Priority by impact:
  - `high` — large, safe wins (delete an unused module and its transitive deps; break a cycle that blocks tree-shaking; split a module two layers depend on in opposite directions)
  - `medium` — meaningful cleanup (a cluster of unused exports, a sizable duplicate worth extracting)
  - **minor or low-confidence → no task** — the snapshot's *Skipped* section is where it goes

**Title**: action-oriented verb — "Remove unused export `parseLegacyConfig` and its 2 helpers",
"Break import cycle between `auth/` and `db/`", "Extract duplicated retry logic in `api/*.ts`".

**Body:**

```
## Problem
<what was found, with file paths — why it is dead / duplicated / cyclic / mislayered>

## Plan
- [ ] 1. <specific change: which files, what to delete, extract or reorder>
- [ ] 2. <next step, if the fix needs one>

## Acceptance criteria
- [ ] <measurable: "src/lib/legacy.ts removed, build + typecheck pass, no remaining importers">
- [ ] <where fallow found it: re-running `npx fallow dead-code` no longer reports it>

## Confidence
<why this is safe — checked for dynamic refs, public API, framework entry points>
```

**Status** — by `docs/auto-approve.md` → *How to pick the status*: a defect (the product or pipeline misbehaves, the fix is reversible, outside the forbidden zones) → `--status approved`; an improvement with an uncertain effect → a hypothesis, not a task; a gate (money, words on the owner's behalf, data loss, legal, the system's rules, direction) → `--status proposed`. The API enforces the weekly cap.

```bash
~/.darkflow/df task create --title "<title>" --source arch-review \
  --priority <high|medium> --status <approved|proposed> --obs <key> --body "$(cat <<'EOF'
<body as above>
EOF
)"
```

Language for all tasks and output: the `language` value from the project config.

## Step 6 — Docs snapshot

Append a `## Architecture` section to today's daily log, `docs/logs/$(date +%F).md` — create the
file if it is not there yet, and never touch a section another routine wrote.

**Found nothing? Append nothing.** No section, no "all clear" line. Silence is the clean
result, and the observation threshold counts on it (see `.darkflow.d/claude.md`).

```markdown
## Architecture

**Scope:** <what was analyzed; fallow version if the TS/JS step ran>

### Summary

| Category | Found | Filed | Notes |
|---|---|---|---|
| Structure / boundaries | | | |
| Dead code | | | |
| Duplication | | | |
| Circular deps | | | |
| Complexity hotspots | | | |
| Dependency hygiene | | | |

### Filed tasks

| Finding | File(s) | Priority | Confidence | Task |
|---|---|---|---|---|

### Skipped (false positives / low confidence)

<deliberately not filed, with the reason — keeps the next audit from re-litigating them>

### Recurring

<findings appearing in 2+ consecutive audits — note how many in a row>
```

## Step 7 — Metrics

One file for both halves — `code-health.json` is gone, `architecture.json` absorbed it.

```bash
~/.darkflow/df task list --source arch-review --state open
```

- `openIssues` = the count
- `status` = `"warning"` if any is priority `critical`/`high`, or `openIssues > 10`; else `"ok"`

`ArchitectureStatus` has no `criticalOpen` column — don't write one, it would be dropped.

Write `.darkflow.d/state/metrics/architecture.json` (create parent directories if needed):

```json
{
  "openIssues": <integer>,
  "status":     "ok" | "warning"
}
```

The worker forwards this file on its next sync.
