# Hypotheses

Central ledger of product hypotheses — every bet being tracked, from first signal to
verdict. The daily logs in `logs/` hold the raw evidence; this file holds the **current
state** of each hypothesis. One entry of truth per bet. IDs are sequential (`H-001`, `H-002`, …)
and never reused.

Agents must read this file before creating tasks from analytics/ads/GSC findings —
a hypothesis already refuted here must not come back as a new task without new data.

**The unit of work is the hypothesis, not the task.** Tasks are its steps. The loop is closed
when the hypothesis has a verdict — not when its task is closed.

## Lifecycle

| Status | Meaning | Who moves it on |
|---|---|---|
| `tracking` | Signal seen, threshold not reached | The owner audit: 3 runs in a row or 2 sources (cheap, reversible changes skip this) |
| `testing until YYYY-MM-DD` | Tasks filed and through policy, change not live yet | `fix-issues` → `verify-task` → deploy |
| `measuring until YYYY-MM-DD` | Change is live, the measurement window is running | The owner audit, on the due date |
| `confirmed` / `refuted` / `abandoned` | Verdict given → one line in Closed | Done. `refuted` → a rollback task |

The `until` date is **machine-read**: write the status exactly as `testing until 2026-12-13` /
`measuring until 2026-12-13` (ISO date, English words) whatever language the rest of the entry is
in. The worker flags every entry whose date has passed as overdue in the Web UI.

`testing` gets its date when the tasks are filed: the expected deploy date. `measuring` gets a
new date on deploy: deploy + the measurement window (below).

Required fields, measurement windows, minimum data and the verdict rule live in
`docs/agent-workflow.md` → *Hypotheses: fields, measurement, verdict* (kept current by Dark Flow
updates — this file is project content and is never overwritten).

---

## Active

<!-- One section (or table row) per open hypothesis. Example:

### H-001 — checkout drop is caused by the new address form
- **Status**: measuring until 2026-06-17
- **Hypothesis**: the 3-field address form added on 2026-05-20 increases friction on mobile
- **Metric**: `address_submitted` / `checkout_started`, mobile
- **Baseline**: 61% (2026-05-06 … 05-19, OpenPanel, n=412)
- **Method**: before/after · **Surface**: /checkout step 2 · **Owner audit**: analytics-review
- **Minimum data**: 30 checkout starts per window
- **Rollback**: revert abc1234
- **Money spent**: $0
- **Source**: analytics-review observation
- **Evidence**: logs/2026-05-27.md ## Analytics (−12%), logs/2026-05-28.md ## Analytics (−8%)
- **Tasks**: #42
-->

*(no active hypotheses yet)*

---

## Closed

One line per verdict — move entries here from Active. This table **is** the record of data
verdicts; add a line to `## Decisions` in `arch.md` only when the verdict constrains future
work (architecture, stack, strategy):

| ID | Hypothesis | Verdict | Metric: before → after | Money spent | Evidence | Task |
|---|---|---|---|---|---|---|
| | | confirmed / refuted / abandoned | | | | |
