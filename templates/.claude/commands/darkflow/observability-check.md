---
description: Check application errors, slow endpoints, database performance, and request volumes, then create tasks.
allowed-tools: Bash, Read, Write, Edit, Glob, Grep, WebFetch, WebSearch
---

## Step 1 — Read project config

Load the project config (contract in `.darkflow.d/claude.md` → *Project config*). Uses: `language`.

## Step 2 — Do the work

Check the observability tool configured for this project (SigNoz, Datadog, Grafana, or equivalent). Specifically:

1. **Errors** — new or spiking error rates in the last 24h; group by error type
2. **Slow endpoints** — URLs with p95 latency > 1s; note the slowest 5
3. **Database queries** — slow queries (> 100ms), N+1 patterns, queries without indexes, highest-volume queries per endpoint
4. **Request volume** — unusual spikes or drops vs the previous 7-day average
5. **Integration health** — are all services reporting? Any gaps in traces or missing spans?

For each finding:
- State the metric and its current value
- Compare to the previous period (yesterday / last week)
- Suggest a concrete fix (add index, cache result, paginate query, etc.)

Create a task for each significant finding. Use `--source signoz` (or the relevant observability tool) and a priority.

**Observation first.** Run `~/.darkflow/df obs list` once, then per finding `~/.darkflow/df obs seen <key> --kind <incident|defect|signal> --title "<title>" --note "<number / evidence>"` (reuse an existing key). Key: `signoz:<METHOD> <route> <status|slow>`. Errors, 5xx, slow endpoints and slow queries are `defect`; volume spikes/drops and tracing gaps are `signal`. Act on the printed decision per `docs/agent-workflow.md` → *Observations*: only `file-task` files (a `signal` `candidate` is left for `plan-hypotheses`); add `--obs <key>` to `df task create`.

**Status** — by `docs/auto-approve.md` → *How to pick the status*. Errors, 5xx, slow endpoints and slow queries are **defects** → `--status approved` (a plain additive index included). A fix that needs a data-changing migration, touches a forbidden zone, or changes behaviour beyond the fix (caching strategy, denormalisation) → `--status proposed`.

Priority vocabulary: `critical` / `high` / `medium` / `low`. **Only create tasks for `critical` / `high` / `medium`** — `low`-priority findings are skipped (record them under Hypotheses in the snapshot instead).

**Task format (required):**

- **Title**: action-oriented verb — "Add index on X", "Cache Y endpoint", "Fix N+1 in Z" — never just a description of the symptom ("Slow endpoint detected", "High error rate on X")
- **Body**:
  ```
  ## Problem
  <metric, current value, comparison to previous period>

  ## Plan
  - [ ] 1. <concrete fix — specific table, query, endpoint, or config to change>
  - [ ] 2. <next step, if the fix needs one>

  ## Acceptance criteria
  - [ ] <measurable outcome, e.g. "p95 latency on /api/users drops below 500ms">
  - [ ] <additional criterion if needed>
  ```

Create with:
```bash
~/.darkflow/df task create --title "<title>" --source signoz \
  --priority <critical|high|medium> --status <approved|proposed> --obs <key> --body "$(cat <<'EOF'
<body as above>
EOF
)"
```

Language for all tasks and output: the `language` value from `.darkflow.d/state/config.json`.

## Step 3 — Write docs snapshot

Append a `## Performance` section to today's daily log, `docs/logs/$(date +%F).md` — create the
file if it is not there yet, and never touch a section another routine wrote.

**Found nothing? Append nothing.** No section, no "all clear" line. Silence is the clean
result, and the observation threshold counts on it (see `.darkflow.d/claude.md`).

```markdown
## Performance

**Tool:** <SigNoz / Datadog / Grafana / other>
**Period:** last 24h

### Key Metrics

| Metric | Value | vs yesterday |
|---|---|---|
| Error rate | | |
| p95 latency (slowest endpoint) | | |
| Slow queries (> 100ms) | | |
| Request volume | | |

### Findings

<list significant findings — group by: errors / latency / DB / integrations>

### Recurring Issues

<issues appearing in 2+ consecutive snapshots — note how many snapshots in a row>

### Hypotheses

<one pointer line per bet: H-NNN + evidence status — the bet itself is in the database: `df hyp view H-NNN`>

### Recommendations

<each with: metric-basis → specific fix → expected outcome>
```

## Step 4 — After completing

Save an observability snapshot so the Dark Flow worker can forward it to the web UI.

Run `~/.darkflow/df task list --source signoz --state open` (or the relevant observability tool's source), then:
- Count → `openIssues`
- Count those with priority `critical` or `high` → `criticalOpen`
- Derive `status`: `"critical"` if criticalOpen > 0, `"warning"` if openIssues > 5, `"ok"` otherwise

Write `.darkflow.d/state/metrics/observability.json` (create parent directories if needed):

```json
{
  "openIssues":   <integer>,
  "criticalOpen": <integer>,
  "status":       "ok" | "warning" | "critical"
}
```

The worker will pick up this file on its next sync. You do not need to update any HTML files.