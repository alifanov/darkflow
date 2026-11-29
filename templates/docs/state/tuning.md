# Tuning parameters

Start values of the loop's tuning parameters for **this project**. Routines read the value here
when it differs from the default in `docs/agent-workflow.md`. `/darkflow:retro` may change **one**
value per weekly run, **only within its bounds**, and reverts it when the next run shows the
targeted metric got worse. Guard parameters (auto-approve cap, attempt limits, money caps) are not
here: only a human changes those (Web UI settings / `docs/auto-approve.md`).

| Parameter | Value | Bounds |
|---|---|---|
| Observation threshold, runs in a row | 3 | 2–5 |
| Funnel measurement window, days | 14 | 7–28 |
| SEO measurement window, days | 28 | 14–56 |
| Minimum data: visit, signup | 100 | 50–300 |
| Minimum data: activation, checkout start | 30 | 15–100 |
| Minimum data: payment | 3 | 3–10 |
| Hypotheses in work at once (A/B and SEO; bottom of funnel always 1) | 3 | 1–5 |

## History

| Date | Parameter | Old → new | Why | Metric to watch |
|---|---|---|---|---|
| | | | | |
