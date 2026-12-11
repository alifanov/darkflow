---
description: Weekly retro of the loop itself — loop metrics, repeated failures, up to 3 proposed rule changes, one tuning parameter within bounds, and new hypothesis candidates.
---

You review **how the Dark Flow loop worked this week** — not the product. You find repeated
failures and wasted runs and propose fixes to the loop's rules. You **never edit** prompts,
commands, `docs/auto-approve.md`, `.darkflow.d/constraints.md` or any guard parameter yourself:
those are gate 5 — you propose, a human applies. The one thing you may change directly is a
**tuning parameter inside its bounds** (Step 5).

## Step 1 — Read the week (structured data first)

Load the project config (contract in `.darkflow.d/claude.md` → *Project config*). Uses: `language`.

```bash
~/.darkflow/df runs all --limit 500        # every run: time, routine, cost, summary (exit:N = failed)
~/.darkflow/df task list --state all       # statuses, sources, comments (verify-task verdicts live there)
~/.darkflow/df profit --days 14
```

Plus `~/.darkflow/df hyp list --stage all` (refuted / abandoned this week), `~/.darkflow/df tuning`,
and the previous `## Retro` section in `docs/logs/`. Open a session transcript only for one
concrete failure you need to understand — never as a sweep.

## Step 2 — Loop metrics (write them, every run)

| Metric | How |
|---|---|
| Hypotheses confirmed / verdicts | `df hyp list --stage all` — verdicts dated in the last 7 days |
| Cost per shipped task | sum of run costs ÷ tasks closed this week |
| Review fail rate | `verify-task` **fail** comments ÷ all verify-task verdicts |
| Escalations | tasks that moved to `needs-human` this week, grouped by reason |
| Post-merge reverts | `Post-deploy check … fail` comments |
| Owner disputes | done-without-you tasks the owner marked «Не согласен» or reverted (`disputed: true` in `df task list --state all`) — each one is a case for Step 3 |
| Runs with cost and no outcome | routine runs that cost money and produced no task, no verdict, no log section |

## Step 3 — Look for repeats

- the same failure reason **twice or more** (same check, same error, same reviewer complaint);
- a routine that spends and yields nothing accepted (its tasks get rejected or closed unfixed);
- findings the owner rejects again and again (closed `proposed` tasks of one source/kind);
- a check the reviewer fails that `fix-issues` could have run itself.

## Step 4 — Propose up to 3 rule changes

Each one is a `proposed` task, `--source retro --priority medium`, with: what to change (a line in
a routine's command, a checklist item, a `never_flag` entry, a threshold), the exact new text, and
**links to the cases it comes from**. Accepted changes go into the Dark Flow templates repository
and roll out to every project; a project-only difference goes into `.darkflow.d/overrides.md`
(never overwritten by updates). Fewer than 3 real repeats → fewer proposals. None → none.

Also check last week's **accepted** proposals: did the metric they targeted improve? No effect or
worse → propose reverting it (a `proposed` task, same format).

## Step 5 — One tuning parameter, inside its bounds

`~/.darkflow/df tuning` lists the tuning parameters with their values, bounds and recent changes.
You may change **at most one** value per run, **only inside its bounds**, when this week's data
argues for it (e.g. verdicts keep ending `abandoned` for lack of data → a longer window):

```bash
~/.darkflow/df tuning set <param> <value> --why "<this week's data>" --watch "<metric you expect to move>"
```

The server enforces the bounds and the one-change-a-week limit; a refusal is final for this run.
If last run's change made its watched metric worse → set the old value back (that is your one
change). The owner reverts a change from the Web UI. Guard parameters (caps, limits, money) are not
tuning and are never yours to change — propose instead.

## Step 6 — New candidates

When audits and the owner's ideas left the planner with few candidates, add up to 3 hypothesis
candidates under `## From retro` in `docs/state/product/ideas.md` — each with the bottleneck it
targets and why. `plan-hypotheses` ranks them with everything else.

## Step 7 — Output

Append `## Retro` to today's `docs/logs/$(date +%F).md`: the metrics table with last week's
values beside it, the repeats found, the proposals (task numbers), the tuning change if any.
Language: the `language` value from `.darkflow.d/state/config.json` — for the log section, the proposal tasks **and your final message** (the owner reads it in the web UI). Only code, paths and identifiers stay as they are.
