---
description: Review paid ads performance (Google Ads, Meta Ads, or equivalent) and create tasks.
allowed-tools: Bash, Read, Write, Edit, Glob, Grep, WebFetch, WebSearch
---

## Step 1 — Read project config

Load the project config (contract in `.darkflow.d/claude.md` → *Project config*). Uses: `language`, `minPriority`.

## Step 1.5 — Verdicts on your own hypotheses (before anything new)

Run the **verdict step** from `docs/agent-workflow.md` → *Hypotheses: fields, measurement, verdict*
for every entry of `~/.darkflow/df hyp list --stage open` whose *Owner audit* is `ads-review` and whose
`until` date is today or earlier. Judge **per campaign** on conversions and cost per conversion against the baseline window. A campaign under test is stopped by the spend threshold (spend with no conversions), not by a run count.

Nothing due → skip this step silently. Every verdict → `df hyp set` and one pointer line in
today's log section. A `refuted` bet whose change costs something to keep → rollback task,
`--status approved`.

## Step 2 — Do the work

Check the paid ads account configured for this project for the last 7 days. Specifically:

1. **Campaign performance** — impressions, clicks, CTR, CPC, conversions, CPA, ROAS per campaign
2. **Budget utilisation** — daily budget vs actual spend; underspending or overspending campaigns
3. **Keyword performance** — top and bottom keywords by conversion rate; wasted-spend keywords
4. **Audience and placement** — which audiences/placements drive CPA below target vs above
5. **Trends** — week-over-week change in spend, conversions, CPA, ROAS

For each finding:
- State the metric and its current value
- Compare to the previous 7-day period
- Suggest a concrete action (pause keyword, increase budget, adjust bid, add negative keyword, etc.)

Create a task for each significant finding. Use `--source ads` and a priority.

Priority vocabulary: `critical` / `high` / `medium` / `low`. **Never inflate a priority to clear
the project's `minPriority` floor** — the floor decides what gets filed, not you. If `df task
create` is rejected (`priority <x> below project minPriority <y>`), keep the honest priority,
record the finding under Hypotheses in the snapshot, and surface the rejection in the output.

**Observation first.** Run `~/.darkflow/df obs list` once, then per finding `~/.darkflow/df obs seen <key> --kind <incident|defect|signal> --title "<title>" --note "<number / evidence>"` (reuse an existing key). Key: `ads:<campaign> <issue>`. Broken tracking, disapproved ads or a stopped campaign are a `defect`; CPA/ROAS/CTR drift and wasted spend are a `signal`. Act on the printed decision per `docs/agent-workflow.md` → *Observations*: only `file-task` files; a `signal` `candidate` is filed as below; add `--obs <key>` to `df task create`.

**Task format (required):**

- **Title**: action-oriented verb — "Pause wasted-spend keyword X", "Increase budget on campaign Y", "Add negative keyword Z" — never just a description of the observation
- **Body**:
  ```
  ## Problem
  <metric, current value, comparison to previous period>

  ## Plan
  - [ ] 1. <concrete action — specific campaign, ad group, keyword, or audience to change>
  - [ ] 2. <next step, if the fix needs one>

  ## Acceptance criteria
  - [ ] <measurable outcome, e.g. "CPA on campaign X drops below $15">
  - [ ] <additional criterion if needed>
  ```

Create with:
```bash
~/.darkflow/df task create --title "<title>" --source ads \
  --priority <critical|high|medium|low> --status approved --obs <key> --body "$(cat <<'EOF'
<body as above>
EOF
)"
```

Language for all tasks and output: the `language` value from `.darkflow.d/state/config.json`.

## Step 2.5 — Apply the allowed actions yourself

Ad tasks have no other executor — `fix-issues` works on code. So this command applies the one
class of change the owner has permitted without asking (`docs/auto-approve.md` → *Money*):
**actions that only lower spend.** Everything that raises it is filed `approved`, but the step that spends ends as `needs-human` (the agent has no card).

| Action | Allowed here? | Rule |
|---|---|---|
| Pause a campaign that spent **≥ $100** in the window with **0 conversions** | ✅ apply | the automatic stop |
| Pause a keyword / ad group / placement with spend and 0 conversions three runs in a row | ✅ apply | the hypothesis threshold for wasted spend |
| Add a negative keyword for a search term with spend and 0 conversions | ✅ apply | lowers spend only |
| Lower a daily budget so the project's total stays **≤ $15/day** | ✅ apply | the daily cap |
| Raise a budget, raise a bid, enable a paused campaign, create a campaign / ad group / ad | ❌ `approved` task; the spending step ends `needs-human` | always a human |

How:

1. Use the project's **Google Ads MCP server** (`googleAds_pause_campaign`,
   `googleAds_pause_ad_group`, `googleAds_add_negative_keyword`, `googleAds_update_campaign` /
   budget tools). Before each write, re-read the entity — act only if it still matches the rule.
2. After each write, read it back to confirm it took effect.
3. Record every applied action in the daily log under `### Applied` (what, why — the numbers,
   before → after) and as a **closed** task so the owner sees it in the history:
   `df task create --source ads --priority high --status approved …` → `df task comment` with the
   numbers → `df task close` right away.
4. No write access (no MCP server, auth error, read-only token) → do not fall back to anything
   else: file the same actions as **one** `needs-human` task with the exact list of changes.
5. A paused campaign that was part of a hypothesis (`per campaign` method) → its verdict is
   due now (Step 1.5 rules).

## Step 3 — Write docs snapshot

Append a `## Ads` section to today's daily log, `docs/logs/$(date +%F).md` — create the
file if it is not there yet, and never touch a section another routine wrote.

**Found nothing? Append nothing.** No section, no "all clear" line. Silence is the clean
result, and the observation threshold counts on it (see `.darkflow.d/claude.md`).

```markdown
## Ads

**Account:** <Google Ads / Meta Ads / other>
**Period:** last 7 days

### Key Metrics

| Metric | Value | vs previous 7d |
|---|---|---|
| Spend | | |
| Conversions | | |
| CPA | | |
| ROAS | | |
| CTR | | |

### Campaign Breakdown

<table or bullet list of campaign-level performance>

### Findings

<list of significant observations — wasted spend, outperforming segments, budget issues>

### Recurring Issues

<patterns appearing in 2+ consecutive reviews — note how many reviews in a row>

### Hypotheses

<one pointer line per bet: H-NNN + evidence status — the bet itself is in the database: `df hyp view H-NNN`>

### Recommendations

<each with: metric-basis → specific action → expected impact>
```

## Step 4 — After completing

Save an ads snapshot so the Dark Flow worker can forward it to the web UI.

Run `~/.darkflow/df task list --source ads --state open`, then:
- Count → `openIssues`
- Count those with priority `critical` or `high` → `criticalOpen`
- Derive `status`: `"warning"` if criticalOpen > 0, `"ok"` otherwise
- Total ad spend across **all** campaigns for the last 7 days, in USD, as reported by the ad
  platform (the same window as the `Spend` row in Key Metrics) → `spend7d`. No access to the
  spend number this run → `null`, never an estimate. It is subtracted from the project's
  `profit7d`.

Write `.darkflow.d/state/metrics/ads.json` (create parent directories if needed):

```json
{
  "openIssues":   <integer>,
  "criticalOpen": <integer>,
  "status":       "ok" | "warning",
  "spend7d":      <float or null>
}
```

The worker will pick up this file on its next sync. You do not need to update any HTML files.
