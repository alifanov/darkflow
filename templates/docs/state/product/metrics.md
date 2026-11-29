# Product Metrics

Canonical definitions of all tracked metrics and analytics events for this project. **This is a definition file, not a values file** — actual measurements live in the `## Analytics` sections of `docs/logs/`.

Agents must read this file before writing analytics queries or instrumentation code to avoid inventing event names.

---

## North Star Metric

| Metric | Definition | Analytics event |
|---|---|---|
| *define your north star here* | | |

---

## Profit (the autonomous loop's project metric)

Computed by Dark Flow, never by hand: `profit7d = revenue7d − adsSpend7d − otherSpend7d − fixedCosts7d`.
It is a project-level number read by the planner, `retro` and the success check — **not** the
verdict metric of a single hypothesis.

| Input | Source |
|---|---|
| `revenue7d` | `.darkflow.d/revenue.sh 7` — net revenue from the billing provider (required) |
| `adsSpend7d` | `/darkflow:ads-review` → `.darkflow.d/state/metrics/ads.json` `spend7d` |
| `otherSpend7d` | `docs/state/spend.csv` — one-off payments (directories, domains, sponsored posts) |
| `fixedCosts7d` | Web UI → Settings → Fixed costs, $ / month (hosting, tools, subscriptions) × 7/30 |

---

## Guard metrics

Watched after every deploy. A guard metric that worsens after a release is an **incident**:
revert first, analyse later. These are not optimised — they only must not get worse.

| Metric | Source | Worse means |
|---|---|---|
| Uptime | `/darkflow:uptime-check` | any `down` |
| Server errors | `/darkflow:observability-check` | error rate up vs the 7 days before the deploy |
| Payments | payment event count (`analytics-review` funnel) | fewer than the minimum in the window |
| Refunds | billing provider | *fill in if the provider exposes them* |

---

## Acquisition

| Metric | Definition | Analytics event / property | Goal |
|---|---|---|---|
| Visitors (7d) | Unique visitors in last 7 days | `$pageview` | |
| Signups | New accounts created | `user_signed_up` | |
| Activation rate | % of signups who complete onboarding | `onboarding_completed` / `user_signed_up` | |

---

## Engagement

| Metric | Definition | Analytics event / property | Goal |
|---|---|---|---|
| DAU / MAU | Daily vs monthly active users | `$pageview` (distinct users) | |
| Core action | *define the action that defines "active"* | | |

---

## Retention

| Metric | Definition | Analytics event / property | Goal |
|---|---|---|---|
| Day-7 retention | % of signups still active 7 days later | | |
| Day-30 retention | % of signups still active 30 days later | | |

---

## Revenue

| Metric | Definition | Analytics event / property | Goal |
|---|---|---|---|
| MRR | Monthly recurring revenue | `subscription_started`, `subscription_cancelled` | |
| Conversion rate | % of signups who pay | `payment_completed` / `user_signed_up` | |
| ARPU | Average revenue per active user | MRR / MAU | |

---

## Analytics event registry

Full list of custom events instrumented in this project:

| Event name | When it fires | Key properties |
|---|---|---|
| *add events as you instrument them* | | |

---

## Notes

- Event names follow snake_case
- All monetary values in `currency` property (ISO 4217 code)
- Update this file whenever a new event is added to the codebase (`When to write` rule in `agent-workflow.md`)
