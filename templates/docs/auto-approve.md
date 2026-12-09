# Auto-approve — when a task skips the human

**Every task a routine files is `--status approved`.** No gates, no triage queue — the loop runs
itself (owner's decision, 2026-12-09). The only `proposed` tasks left are the ones a human files
by hand and the ones born from an email (the API holds those itself: untrusted text never reaches
`fix-issues` on its own).

What stops a risky change is execution, not triage: the forbidden-paths check before merge (below)
and the safety net. A step the agent physically cannot do — pay, sign, register an account — ends
as `needs-human` with one line saying what exactly the owner must do or provide:
`df task needs-human <n> --ask "Paste the GitHub App delivery for push 0d35c0c"`.

**What to file — one question per finding:**

| The finding is… | File |
|---|---|
| an **incident** — broken right now | a task, `approved`, `priority critical` |
| a **defect** — the product misbehaves: an error shown wrongly or not at all, a broken flow, a regression, a bad response, a failing check, a security fix, slow where it was fast | a task, `approved` |
| an **improvement with an uncertain effect** — a new page, copy, a layout, a feature | a hypothesis (`docs/agent-workflow.md`): its steps are `approved` once it reaches `testing` |

## The rules a task meets

1. **It has a reason to exist now:** it is an **incident** (broken right now), a **defect** (the
   product misbehaves — see the table above), a step of a hypothesis in `testing`
   (`df hyp list`), or a category from the allowlist below.
2. **One revert undoes it.** No migration that changes or deletes data.
3. **A forbidden zone is touched only on purpose:** prices and billing, authentication and access,
   legal texts, outgoing emails and publications, the rules of the system itself (this file,
   `.darkflow.d/constraints.md`, `.claude/`, CI config). The task is still `approved`; the diff
   stops at merge for the owner (below).
4. **It can be checked in one pass.** No numeric diff limit — the executor judges, as `fix-issues`
   always has. A big task is not approved whole: it is filed with a `## Plan (multi-run)` and each
   run's PR is reviewed on its own.
5. **It contradicts nothing** in `.darkflow.d/constraints.md` and the `## Decisions` table of
   `docs/state/arch.md`.

## Where it is enforced — not only by the routine's judgement

| Rule | Enforced by |
|---|---|
| 3 — forbidden zones, by path | The **worker, before merge**: a PR whose changed files match `.darkflow.d/forbidden-paths` is not merged → `needs-human`. One exception, from rule 2: when the only hits are the schema and migration files and the migration SQL only **adds** (a nullable column, a column `NOT NULL DEFAULT …`, a table, an index — no `DROP`, `UPDATE`, `DELETE`, `RENAME`, type change), the PR is reviewed as usual |
| 3 — forbidden zones, by meaning | `verify-task` answers `touches_forbidden` for the whole diff → not merged → `needs-human` |
| 2, 4, 5 and the result | `verify-task` against `## Acceptance criteria`, then the hypothesis verdict |

`.darkflow.d/forbidden-paths` — one bash pattern per line (`*` matches across `/`), `#` comments.
The installer seeds a generic list; the project's agent refines it to the real paths of this
codebase (billing module, auth middleware, migrations folder, legal pages), and the owner reviews
it once. The file is itself a forbidden path.

## Safety net (unchanged)

Auto-approve removes the *triage* step, never the *execution* gates: `fix-issues` runs lint → test
→ build (fixing a red check itself, up to 3 attempts), CI must be green, and under
`mergeStrategy=pr` a different engine reviews the PR before the worker merges it.

## Allowlist — categories that are approved without a hypothesis

| Category | Producing command | Match criteria | Notes |
|---|---|---|---|
| Incident | any probe or audit | broken right now: site down, deploy failed, error firing, exploit known | `priority critical`, never held |
| Defect | any audit (`check-ux`, `check-design`, `web-vitals`, `observability-check`, `docs-audit`, `architecture-review`, `build-optimization`, …) | the product or the pipeline misbehaves, the fix is reversible and outside the forbidden zones | |
| Security fix | `/darkflow:security-audit` | `source=security-review`, any priority | Static analysis + live app checks |
| Dependency version update | `/darkflow:security-audit` | `source=vulnerability-report`, Dependabot alerts only | Version upgrades only |
| Database index addition | `/darkflow:observability-check` | `source=signoz`, additive index only | Query rewrites / N+1 fixes / caching are defects — approved too |
| Rollback of a refuted hypothesis | owner audit (verdict step) | the change costs something to keep | `docs/agent-workflow.md` → verdict rule |
| Ads: pause or cut | `/darkflow:ads-review` | lowers spend only | Applied by the command itself, see *Money* |

## Money

**No routine pays** — it has no card. A task that needs a payment is `approved` like any other; the
step that pays ends as `needs-human` with the price and the expected effect. Autonomous payments exist only where a separate permission in the project settings
says so. Token cost is not money here — the engines run on subscriptions.

| What | Rule |
|---|---|
| Ads | Pausing or cutting a campaign with no conversions is the one standing permission (it lowers spend). Daily cap **$15** per project; a campaign that spent **$100** with no conversion is paused. Raising a budget or a new campaign → `needs-human` at the paying step |
| Paid directories | Ceiling **$50** per directory; rank by domain rating, link type (does it pass weight) and traffic; cheaper wins at equal value. A task with price and rating — the human pays |
| Domains | Renewal task **30 days** before expiry (`high`), **7 days** before → `critical`. The human pays |
| Everything else (tools, plans, sponsored posts, paid APIs, refunds) | `needs-human` at the paying step |

## How to extend

1. Add a row to the allowlist above.
2. In the producing command (`templates/.claude/commands/darkflow/<command>.md`) file matching
   tasks with `--status approved` and a one-line reference: *"Auto-approved — see `docs/auto-approve.md`."*
