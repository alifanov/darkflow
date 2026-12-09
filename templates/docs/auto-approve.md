# Auto-approve — when a task skips the human

**The default is `approved`.** The loop runs itself; the owner is called only for the gates
below. A routine files a task **directly as `--status approved`** when **all six rules** hold,
and as `proposed` only when one of them fails — that is, when the task falls into a gate:

| Gate (→ `proposed`) | What |
|---|---|
| Money | any payment, ad budget up, paid placement, domain purchase, price change |
| Words on the owner's behalf | posts, cold emails, non-template replies, directory submissions, public comments |
| Irreversible data | deleting user data, data-changing migrations, mass mailing |
| Legal and identity | terms, privacy, contracts, account registration, KYC, cards |
| The system's rules | this file, `.darkflow.d/constraints.md`, prompts of routines, budgets (`retro` proposals) |
| Direction | positioning, pricing model, audience, a whole new product area |

The owner's triage queue («Needs approval») should hold **only** these. Anything else found
there is a routine filing wrongly — `retro` counts it.

**Say which gate and ask one question.** The owner answers on the Today screen with Yes / No,
so a gated task carries the gate key and a one-line question — not a description:

```bash
~/.darkflow/df task create --status proposed --gate money \
  --ask "Publish the extension to Chrome Web Store? One-time $5 developer fee" --title "…" --body "…"
```

Gate keys: `money`, `public-words`, `data`, `legal`, `system-rules`, `direction`. The same goes
for a stuck task: `df task needs-human <n> --ask "Paste the GitHub App delivery for push 0d35c0c"`
— what exactly the owner must do or provide, in one line.

**How to pick the status — one question per finding:**

| The finding is… | Status |
|---|---|
| an **incident** — broken right now | `approved`, `priority critical` |
| a **defect** — the product misbehaves: an error shown wrongly or not at all, a broken flow, a regression, a bad response, a failing check, a security fix, slow where it was fast | `approved` |
| an **improvement with an uncertain effect** — a new page, copy, a layout, a feature | a hypothesis (`docs/agent-workflow.md`): its steps are `approved` once it reaches `testing` |
| in one of the **gates** above | `proposed` |

## The six rules

1. **It has a reason to exist now:** it is an **incident** (broken right now), a **defect** (the
   product misbehaves — see the table above), a step of a hypothesis in `testing`
   (`df hyp list`), or a category from the allowlist below.
2. **One revert undoes it.** No migration that changes or deletes data.
3. **It stays out of the forbidden zones:** prices and billing, authentication and access, legal
   texts, outgoing emails and publications, the rules of the system itself (this file,
   `.darkflow.d/constraints.md`, `.claude/`, CI config), and any payment — unless a separate
   permission in the project settings allows it.
4. **It can be checked in one pass.** No numeric diff limit — the executor judges, as `fix-issues`
   always has. A big task is not approved whole: it is filed with a `## Plan (multi-run)` and each
   run's PR is reviewed on its own.
5. **It contradicts nothing** in `.darkflow.d/constraints.md` and the `## Decisions` table of
   `docs/state/arch.md`.
6. **The project's autopilot is not in «ask everything» mode** (Autopilot → mode). There is no
   weekly cap. Incidents (`priority critical`) are approved in any mode but pause.

## Where it is enforced — not only by the routine's judgement

| Rule | Enforced by |
|---|---|
| 6 — «ask everything» mode | `POST /api/tasks`: in that mode the task is filed as `proposed`, `df task create` says so on stderr |
| 3 — forbidden zones, by path | The **worker, before merge**: a PR whose changed files match `.darkflow.d/forbidden-paths` is not merged → `needs-human`. One exception, from rule 2: when the only hits are the schema and migration files and the migration SQL only **adds** (a nullable column, a column `NOT NULL DEFAULT …`, a table, an index — no `DROP`, `UPDATE`, `DELETE`, `RENAME`, type change), the PR is reviewed as usual |
| 3 — forbidden zones, by meaning | `verify-task` answers `touches_forbidden` for the whole diff → not merged → `needs-human` |
| 2, 4, 5 and the result | `verify-task` against `## Acceptance criteria`, then the hypothesis verdict |

`.darkflow.d/forbidden-paths` — one bash pattern per line (`*` matches across `/`), `#` comments.
The installer seeds a generic list; the project's agent refines it to the real paths of this
codebase (billing module, auth middleware, migrations folder, legal pages), and the owner reviews
it once. Editing it is itself rule 3 — never auto-approved.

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
| Database index addition | `/darkflow:observability-check` | `source=signoz`, additive index only | Query rewrites / N+1 fixes / caching stay proposed |
| Rollback of a refuted hypothesis | owner audit (verdict step) | the change costs something to keep | `docs/agent-workflow.md` → verdict rule |
| Ads: pause or cut | `/darkflow:ads-review` | lowers spend only | Applied by the command itself, see *Money* |

### Always `proposed`

- Code-scanning / CodeQL findings (may need architectural decisions)
- Secret-scanning findings (manual key rotation)
- Anything about prices, a paid channel or a publication on the owner's behalf
- Raising an ad budget or starting a campaign

## Money

By default **no routine pays**. It prepares a proposal with the price and the expected effect; the
human pays. Autonomous payments exist only where a separate permission in the project settings
says so. Token cost is not money here — the engines run on subscriptions.

| What | Rule |
|---|---|
| Ads | Pausing or cutting a campaign with no conversions is the one standing permission (it lowers spend). Daily cap **$15** per project; a campaign that spent **$100** with no conversion is paused. Raising a budget or a new campaign → `proposed` |
| Paid directories | Ceiling **$50** per directory; rank by domain rating, link type (does it pass weight) and traffic; cheaper wins at equal value. A task with price and rating — the human pays |
| Domains | Renewal task **30 days** before expiry (`high`), **7 days** before → `critical`. The human pays |
| Everything else (tools, plans, sponsored posts, paid APIs, refunds) | A proposal, the human decides |

## How to extend

1. Add a row to the allowlist above — that is a rule change (rule 3), so a human does it.
2. In the producing command (`templates/.claude/commands/darkflow/<command>.md`) file matching
   tasks with `--status approved` and a one-line reference: *"Auto-approved — see `docs/auto-approve.md`."*
