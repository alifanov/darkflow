---
description: Walk the key flows in a real browser at mobile and desktop viewports, then a task per friction point.
allowed-tools: Bash, Read, Write, Edit, Glob, Grep, WebFetch, WebSearch
---

The **behavioural** half of design review. `check-design` looks at surfaces; this one *uses the
product* — clicks through the real flows in a real browser, at a phone width and a desktop width,
and reports where a person would get stuck.

A screenshot of a page proves the page renders. It proves nothing about whether the third step
of checkout can be completed. Only walking it does.

**Proposal-only.** Findings become tasks; nothing is changed here.

## Step 1 — Read project config

Load the project config (contract in `.darkflow.d/claude.md` → *Project config*). Uses: `language`, `stagingUrl`, `domain`.

Walk `stagingUrl` when it is set, otherwise `domain`. **Never walk a production flow that writes
real data** — no live payments, no real emails, no destructive account actions. If only `domain`
is set, stop before any irreversible step and note in the snapshot which step you could not take.

If neither URL is set, there is nothing to walk: write nothing and stop. Do not substitute a
code reading — that is `check-design`'s job, and a flow that was never walked must not be
reported as if it had been.

## Step 2 — Pick the flows

**Start from the data, not the sitemap.** If `analytics-review` has run, it already named the
step that loses the most people:

```bash
cat .darkflow.d/state/metrics/analytics.json 2>/dev/null      # visitors, window
rg -A30 '^## Analytics' docs/logs/*.md | tail -60             # the funnel table + headline drop
```
That step's flow is walked **first**, and its finding outranks anything found elsewhere — it is the
one with a number attached. No such section (never ran, or a clean run) → pick flows as below.

Read `docs/state/spec/flows/` when it exists — those are the flows the product says it has.
Otherwise derive them from `sitemap.xml` and the navigation: the entry path (landing → signup),
the core job the product exists for, and the money path (pricing → checkout) when there is one.
Three to five flows. More than that and nothing gets walked properly.

## Step 3 — Walk them

Use the `ego-browser` skill (fall back to `agent-browser`) at two viewports:

- **mobile** — 390 × 844
- **desktop** — 1440 × 900

For every flow, at both widths, record what actually happened at each step:

- Does each step complete, and is the next one obvious without hunting?
- Loading, empty, and error states — trigger them: submit the form empty, use a bad value, open a
  list with no items. A state nobody can reach is not a state.
- Anything that only breaks at one width — a tap target too small, a modal that traps scroll, a
  sticky bar covering the submit button.
- Where you had to stop and think. That hesitation is the finding.

## Step 4 — Scored critique

/impeccable:critique

## Step 5 — Deduplicate, then file

`check-design` and this routine see the same screens, so dedupe by observation (shared across routines), not by `--source`.

**Observation first.** Run `~/.darkflow/df obs list` once, then per finding `~/.darkflow/df obs seen <key> --kind <incident|defect|signal> --title "<title>" --note "<number / evidence>"` (reuse an existing key). Key: `ux:<flow> <step>`. A broken step, error or dead end is a `defect`; friction, copy or layout weakness is a `signal`. Act on the printed decision per `docs/agent-workflow.md` → *Observations*: only `file-task` files (a `signal` `candidate` becomes a hypothesis or is left for `plan-hypotheses`, not a task); add `--obs <key>` to `df task create`.

- `--source ux`, `--status` by the rule below
- Priority:
  - `high` — a flow that cannot be completed at one of the viewports, a dead end with no way back, a missing error state on a critical path
  - `medium` — friction that costs a step or a guess, an unclear empty state, an inconsistent pattern between two flows
  - **minor polish → no task.** Snapshot Recommendations, nowhere else.

**Title**: action-oriented verb naming the flow and the viewport where it broke — "Fix checkout
step 3 unreachable on mobile (390px)", "Add error state to signup form on invalid email",
"Clarify empty state on projects list". Never a bare observation.

**Body:**

```
## Problem
<flow, step, viewport. What you did, what happened, what you expected>

## Plan
- [ ] 1. <concrete change — specific page, component, copy or flow step>
- [ ] 2. <next step, if the fix needs one>

## Acceptance criteria
- [ ] <verifiable outcome — the flow completes at 390px, the error message appears, …>
```

**Status** — by `docs/auto-approve.md` → *How to pick the status*: a defect (the product or pipeline misbehaves, the fix is reversible, outside the forbidden zones) → `--status approved`; an improvement with an uncertain effect → a hypothesis, not a task; a gate (money, words on the owner's behalf, data loss, legal, the system's rules, direction) → `--status proposed`. The API files it as `proposed` when the project is in «ask everything» mode.

```bash
~/.darkflow/df task create --title "<title>" --source ux \
  --priority <high|medium> --status <approved|proposed> --obs <key> --body "$(cat <<'EOF'
<body as above>
EOF
)"
```

Language for all tasks and output: the `language` value from the project config.

## Step 6 — Docs snapshot

Append a `## UX` section to today's daily log, `docs/logs/$(date +%F).md` — create the
file if it is not there yet, and never touch a section another routine wrote.

**Found nothing? Append nothing.** No section, no "all clear" line. Silence is the clean
result, and the observation threshold counts on it (see `.darkflow.d/claude.md`).

```markdown
## UX

**Walked:** <URL> · mobile 390×844, desktop 1440×900

### Flows

| Flow | Mobile | Desktop | Where it broke |
|---|---|---|---|
| | pass / friction / fail | pass / friction / fail | |

### States checked

| Screen | Loading | Empty | Error |
|---|---|---|---|
| | ok / missing | ok / missing | ok / missing |

### Not walked

<steps skipped because they would write real data, and why>

### Recurring

<findings appearing in 2+ consecutive walks — note how many in a row>

### Recommendations

<flow → what to improve → acceptance criterion>
```

No metrics file: nothing in the worker forwards a UX metric today, and writing one nobody reads
only freezes a widget on a stale value.
