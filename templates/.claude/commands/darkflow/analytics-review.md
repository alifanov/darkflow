---
description: Review analytics and recent commits, then create tasks.
allowed-tools: Bash, Read, Write, Edit, Glob, Grep, WebFetch, WebSearch, AskUserQuestion
---

## Step 1 — Config, funnel definition, window size

Load the project config (contract in `.darkflow.d/claude.md` → *Project config*). Uses: `language`, `minPriority`.

Analytics come from **`~/.darkflow/openpanel`**, a read-only CLI over the self-hosted export API.
Run it **from the project root** — that is how it finds the project's credentials (`.env`, or
`.claude/settings.local.json` → `env`). There is no OpenPanel MCP: `openpanel-mcp-server` never
answers the stdio handshake, so never try to register or reconnect one.

```bash
~/.darkflow/openpanel funnel --days 7 --events session_start   # smoke test + the visitor number
```
**Exits with `missing credentials: …` → stop here**: write the snapshot (Step 6) with `null` values,
say in one line which variable is missing, and exit without tasks.

**Read the project's metrics doc before querying anything** (usually
`docs/state/product/metrics.md`; find it via *When to read docs* in `.darkflow.d/claude.md`). It
defines the canonical funnel, the real event names, and any project quirk that changes how a
number is read — events that fire twice per action, test accounts filtered in code rather than in
OpenPanel. **Never invent event names**: a query for an event that does not exist returns no
series, which is indistinguishable from a real zero.

**No signal gate — every run walks every step.** `profiles` on the top-of-funnel event is the
visitor number. A small window (under **100 visitors**, or the first real funnel step under **10
entries**) does not stop the run: flag it in one line, read conversions as direction rather than
precise rates, and let the thresholds in Step 4 and Step 6 hold back tasks.

What the CLI does and does not do:

- **`--prev` gives the previous equal window** in the same command — use it instead of running a
  second window by hand, and never pass `--start end-7` (both ends are inclusive, so that
  double-counts the boundary day).
- **Event properties are not readable at all.** No `amount`, `plan`, `source`, `method` — the
  export endpoint does not return them. A question that rests on a property is *not measurable
  here*; take it from the billing provider or the database, and never report it as zero.
- **There is no `device` field** — mobile vs desktop reads off `os`.
- Every number is counted client-side from raw rows, so cost is real: ~10 requests per 1000 rows
  per event per window. Stay inside **one 7-day window** and drop a cut rather than widen the run.

## Step 1.5 — Verdicts on your own hypotheses (before anything new)

Run the **verdict step** from `docs/agent-workflow.md` → *Hypotheses: fields, measurement, verdict*
for every entry in `docs/state/hypotheses.md` whose *Owner audit* is `analytics-review` and whose
`testing until` / `measuring until` date is today or earlier. Measure the **Metric** with the same `~/.darkflow/openpanel` queries as Step 2, over a window of the same length as the baseline; A/B bets compare the `variant` property (`docs/ab-test.md`).

Nothing due → skip this step silently. Every verdict → one line in Closed and one pointer line in
today's log section. A `refuted` bet whose change costs something to keep → rollback task,
`--status approved`.

## Step 2 — The funnel, and how it moved

The core of the routine — two commands over the same event list, in the order the metrics doc
defines:

```bash
YDAY=$(date -v-1d +%F 2>/dev/null || date -d yesterday +%F)
~/.darkflow/openpanel funnel --prev --days 7 --events <step1,step2,step3,...>              # week vs previous week
~/.darkflow/openpanel funnel --prev --days 1 --end "$YDAY" --events <step1,step2,step3,...>  # yesterday vs the day before
```

**Yesterday, never today.** `--end` defaults to today, and today is a partial day — a
today-vs-yesterday table shows a fake collapse on every single step.

A table with **every step of the canonical funnel**, top to bottom, no step omitted:

| Step | 7d | Step conversion | Δ WoW | Δ DoD |
|---|---|---|---|---|

- The two deltas answer different questions. **Δ WoW is the trend; Δ DoD is the alarm** — a step
  that fell yesterday but not over the week points at something that shipped or broke in the last
  day, and Step 4 has the commit list to match it against.
- One day is a small sample: a DoD move on a step with fewer than 10 entries is noise. Say so and
  lean on WoW rather than reporting a percentage off three conversions.

- **Report `profiles`, not `events`** — an event that fires both server- and client-side counts
  twice, and `profiles` is stable per identified user. `devices` only covers client-side sends
  (a server send has no `deviceId`). Say which column you are quoting.
- A step that is **zero** is reported as zero, with how long it has been zero.
- State the **single largest drop between adjacent steps** explicitly — that is the headline
  finding, everything else is secondary to it.
- **The funnel ends at the payment event itself, never at "reached checkout".** The event *count*
  is measurable here like any other step — it is only the money amount that OpenPanel cannot give
  (Step 6). A funnel whose last step is `checkout_started` cannot answer why sales are low.
- A step nothing is instrumented for is a blind spot, not a zero — that is a finding in itself. A
  missing payment event is the highest-priority instrumentation gap there is: file it.

## Step 3 — Segment the largest drop

Do **not** cut the whole funnel three ways by default. Take the step with the largest drop and cut
**that step** only:

```bash
~/.darkflow/openpanel breakdown --event <step> --by os      # then country, then path
```

Stop as soon as a cut leaves segments in single digits. Widen to 30 days if that rescues the
sample; say which window each table uses. A difference resting on one or two conversions is a
direction, never a result, and never a task.

**Server-side events carry no os, browser or country** — they show up as `(server/unset)`.
Segment down to the last client-side step and say where the cut stops, rather than reporting a
server step as "unknown".

## Step 3.5 — Why that step drops

A count says a step loses people; it never says why. Before writing a single finding about the
largest drop, look at the step itself:

1. **Walk it.** Open the page or flow of the failing step in a real browser (the `ego-browser`
   skill, fall back to `agent-browser`), at a phone width, and try to complete it as a stranger
   would. Record: console errors, a request that returns 4xx/5xx, a CTA that does nothing, a form
   that rejects valid input, a redirect that loops.
2. **Check the errors behind it.** Query the project's observability tool for errors and 5xx on
   that page's routes over the same window. An error spike starting the day the step fell *is* the
   finding — the conversion number is only how it was noticed.

**Real breakage is an incident, not an observation**: file it on first sight with
`--status approved` and skip the 3-run threshold in Step 5 entirely. Nothing broken → say so in one
line and the drop stays an ordinary observation.

One page, one pass, aimed at the failing step. The full flow walk is `/darkflow:check-ux` and the
full error sweep is `/darkflow:observability-check`.

## Step 4 — Commits, hypotheses, everything else

**What shipped.** List the window's commits by date and line them up against the Step 2 deltas:

```bash
git log --since="7 days ago" --date=short --pretty='%ad %h %s'
```
A step that dropped on the day a commit touching that page landed is a **causal lead** — name the
commit, its date and the step in the finding. A commit that touched nothing on that path is not a
lead, however good the timing looks.

**The hypothesis ledger** — `docs/state/hypotheses.md`, read before anything is proposed:

- **Open bets** (`tracking`, `testing until …`, `measuring until …`) on a step that moved this window → update the entry's
  evidence counter and state which way the data went. That is what the ledger is for.
- **Closed bets** (`confirmed`, `refuted`, `abandoned`) → a refuted bet does not return as a
  finding without *new* data. And when the funnel now contradicts a `confirmed` one, that
  contradiction is the headline, ahead of any fresh observation.

**The rest of the window:** activation and feature events, retention signals, anomalies.

Paid ads are `/darkflow:ads-review`. The CLI only reads (`GET /export/events`), so there is
nothing to create in OpenPanel from here.

## Step 5 — Findings → recommendations → delivery

**Threshold.** Check the streak before proposing anything (*Observation → task* in
`.darkflow.d/claude.md`):

```bash
~/.darkflow/df runs analytics-review --limit 5     # how many times this routine actually ran
rg -l '^## Analytics' docs/logs/                   # which days carried the observation
```
**Windows must not overlap.** This routine runs **weekly**, so each run reads its own 7 days and
three runs in a row are three separate weeks. A streak counted on overlapping windows (daily runs
each re-reading the same 7 days) counts one observation several times — never do that; if runs
were closer than 7 days apart, count only those whose windows do not overlap.

A finding below the threshold goes to `docs/state/hypotheses.md` and the daily log, not into a
recommendation. Read that ledger first — a refuted bet does not come back without new data.
A **cheap, reversible** change (copy, a title, a CTA label — one revert undoes it, no money) needs
no streak: propose it from the first observation as a hypothesis with Metric, Baseline and an
`until` date. The streak is for expensive changes.

**Blocked by an experiment.** If a hypothesis is `measuring` on the same funnel surface (or a
pre-registered experiment is open there), acting now destroys the measurement: say so, name its
`until` date, and hold. One `measuring` bet per funnel surface; on the top of the funnel an A/B
test per page is the exception (`docs/ab-test.md`), since its variants run side by side.

**Duplicates.** A funnel finding is often already filed by another routine on the same page or
flow, so check wider than your own source:

```bash
~/.darkflow/df task list --state open
```
Same metric / funnel step / page → do not file again; update the existing task only if the
situation materially changed.

**Priority:** `critical` — revenue or signup loss right now · `high` — sizeable drop-off on a key
flow · `medium` — non-urgent optimisation · `low` — polish, instrumentation gaps. **Anything that
touches money — payments, renewals, subscriber churn, refunds, ad spend with no return — is never
below `high`.** **Never inflate
a priority to clear `minPriority`.** If `df task create` is rejected (`priority <x> below project
minPriority <y>`), keep the honest priority, log the finding, and surface the rejection in the
output so the owner can raise it by hand.

**Delivery.** Every run ends with recommendations addressed to the owner, ranked by expected
impact and numbered so they can be picked by number — never on "tasks created" alone, never on a
metrics dump with no conclusion. `$DARKFLOW_HEADLESS` is set when the worker runs this routine:

- **Set** — no one is there to answer: file each recommendation that cleared the threshold, then
  print the ranked list with its task number next to each.
- **Unset** (a human typed `/darkflow:analytics-review`) — file nothing unasked: present the
  ranked list, then one `AskUserQuestion` (`multiSelect: true`, one option per recommendation
  labelled with its priority) and file exactly what is chosen.

**Status — `approved` or `proposed`.** A task that is a step of a hypothesis you are moving to
`testing` is filed `--status approved` when it passes all six rules of `docs/auto-approve.md`
(one revert undoes it, no forbidden zone, checkable in one pass, no constraint broken); the API
enforces the weekly cap and answers on stderr when it files the task as `proposed` instead.
A **defect** (a broken step, an error, a regression — reversible, outside the forbidden zones) is `--status approved` too. `--status proposed` is only for the gates in `docs/auto-approve.md` (money, words on the owner's behalf, data loss, legal, the system's rules, direction).

**Task format (required):**

- **Title**: action-oriented verb — "Fix drop-off on Y step", "Instrument Z event" — never a
  statement of observation ("Low conversion on step 2")
- **Body**:
  ```
  ## Problem
  <what the data shows and why it matters — numbers, the segment it applies to, file:line>

  ## Plan
  - [ ] 1. <concrete action — specific page, flow, component, or event>
  - [ ] 2. <next step, if the fix needs one>

  ## Acceptance criteria
  - [ ] <measurable outcome, e.g. "Step 2 → Step 3 conversion rises above 60%">
  ```

```bash
~/.darkflow/df task create --title "<title>" --source openpanel \
  --priority <critical|high|medium|low> --status <approved|proposed> --body "$(cat <<'EOF'
<body as above>
EOF
)"
```

## Step 6 — Snapshot, then the daily log

**Write the snapshot first** — a run that dies later still leaves the web UI a fresh number.
`.darkflow.d/state/metrics/analytics.json` (create parent directories):

```json
{
  "usersTotal":  <integer or null>,
  "visitors7d":  <integer or null>,
  "revenue7d":   <float or null>,
  "adsSpend7d":  null,
  "currency":    "USD"
}
```

`visitors7d` is `profiles` on the top-of-funnel event from Step 1.

**How many sales is a funnel step; how much they brought is not.** The payment event's *count*
belongs in Step 2 with every other step and is measured there. Only the **amount** is out of reach:
it lives in that event's `amount` property, and the export endpoint returns no properties at all.
Never estimate money from event counts.

`revenue7d` therefore comes from the billing provider, through the project-local **revenue hook**:

```bash
[ -x .darkflow.d/revenue.sh ] && .darkflow.d/revenue.sh 7    # prints one line: "<amount> <currency>", e.g. "412.00 USD"
```
Use **net** revenue (after provider fees and taxes) when the provider reports it — this number
feeds `profit7d`. The hook is **required** for the autonomous loop: profit is the project's
metric, and the worker raises a `revenue-hook-missing` alert in the Web UI while it is absent.
Writing it is per-project work (Stripe, Paddle, Polar, the app's own database) — a few lines of
`curl`, deliberately not shipped in this template. No hook, a non-zero exit, or unparseable output
→ `revenue7d` stays `null` (and so does `profit7d`), the run says so in one line, and the funnel
analysis still runs: it still ends at the payment event and still shows where sales are lost.
Never put a guessed number in `revenue7d`. `usersTotal` is a lifetime number, not a 7-day one: fill it only if the metrics
doc names an event or source that carries it, otherwise `null`. `adsSpend7d` stays `null` here —
ad spend is owned by `/darkflow:ads-review` (its `ads.json` `spend7d`), and the worker merges it in.

**Profit is computed, never written by hand.** On sync the worker adds `adsSpend7d` (from
`ads.json`) and `otherSpend7d` (rows of `docs/state/spend.csv` dated within the last 7 days:
paid directories, domains, sponsored posts — `date,category,amount_usd,note`), and the webapp
stores `profit7d = revenue7d − adsSpend7d − otherSpend7d − fixedCosts7d`, where `fixedCosts7d`
is 7/30 of the project's **Fixed costs, $ / month** setting. Token cost (`costUsd`) is shown
beside it for reference and is not subtracted — the engines run on subscriptions, which belong in
the fixed costs.

Then append a `## Analytics` section to `docs/logs/$(date +%F).md`, reusing the exact heading
previous runs used so the streak stays greppable. It carries: the funnel table, the headline drop,
the segment tables, activation and feature counts, ledger updates, and — when a finding did not
become a task — **why not** (below threshold / open experiment / priority floor).

**Found nothing? Append nothing.** No section, no "all clear" line. Silence is the clean result,
and the observation threshold counts on it.

Language for all tasks and output: the `language` value from `.darkflow.d/state/config.json`.

The worker picks the snapshot up on its next sync — no HTML to update, no API to call.
