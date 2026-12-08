---
description: Check Coolify deployment status; file a critical-priority task on a failed deploy. Passive — fixes nothing.
allowed-tools: Bash, Read, Write, Edit, Glob, Grep, WebFetch, WebSearch
---

Check the Coolify **deployment status** for this project: detect failed/red deploys and create a high-priority task. This is a passive health check — it does not auto-fix or trigger anything.

This command only looks at the deployment pipeline status. Runtime container errors, crashes, and OOM signals are covered by your observability tool (SigNoz/Datadog/Grafana) via `/darkflow:observability-check`, since container logs already ship there.

All Coolify data is fetched via the official `coolify` CLI (not an MCP server). Config lives at `~/.config/coolify/config.json`.

## Step 1 — Read project config

Load the project config (contract in `.darkflow.d/claude.md` → *Project config*). Uses: `coolify_app`, `language`.

## Step 2 — Resolve the app UUID

If `coolify_app` is not set, list apps and find the UUID by name/project:

```bash
coolify app list
```

## Step 3 — Check deployment status

Check the deployment history for failed/red deploys:

```bash
coolify app deployments list APP_UUID
```

- If the latest deployment is in a **failed or error state**: it is an `incident`. Report it first — `~/.darkflow/df obs seen coolify:deploy-failed --kind incident --title "<error summary>" --note "<deployment uuid>"` (decision table: `docs/agent-workflow.md` → *Observations*). `linked` → a task already covers it, file nothing; `file-task` → create a critical-priority task:
  - `--source infra --priority critical --status approved` — a failed deploy is an incident (`docs/auto-approve.md`)
  - Title: "Fix failed deployment: <error summary>"
  - Body: the deployment metadata + identified error. For details of the failed deploy:
    ```bash
    coolify deploy get DEPLOYMENT_UUID --format pretty
    ```
  - Create with:
    ```bash
    ~/.darkflow/df task create --title "Fix failed deployment: <error summary>" \
      --source infra --priority critical --status approved --obs coolify:deploy-failed --body "<deployment metadata + error>"
    ```

If the latest deployment succeeded, output: `Coolify deployment OK — latest deploy succeeded.`

## Step 4 — Is prod on the latest code commit?

A push webhook Coolify never received leaves the last deploy `finished` while prod lags the base branch — Step 3 can't see it. Compare the last finished deploy with the last commit Coolify *would* deploy (its `watch_paths` filter applied). Uses `branch` from the config.

```bash
APP=APP_UUID; BR=<branch from config>
deployed=$(coolify app deployments list $APP --format json 2>/dev/null | jq -r '[.[]|select(.status=="finished")][0].commit')
git fetch -q origin $BR
# last commit Coolify would deploy: watch_paths → git pathspecs ("!docs/**" → ":(glob,exclude)docs/**"; empty → ".")
code=$(coolify app get $APP --format json 2>/dev/null \
  | jq -j '(.watch_paths // "") | split("\n")[] | select(length>0) | (if startswith("!") then ":(glob,exclude)"+.[1:] else ":(glob)"+. end) + "\u0000"' \
  | xargs -0 git log -1 --format=%H origin/$BR -- .)
git merge-base --is-ancestor "$code" "$deployed" && echo "prod up to date" \
  || echo "LAG: $code ($(git log -1 --format=%cI $code)) not deployed; prod on $deployed"
```

Never print `coolify app get` output whole — it carries the rendered compose with secrets; only pipe it through `jq`.

- Up to date, or the lagging commit is < 30 min old (a deploy may be in flight) → nothing.
- Lag > 30 min → `incident`: `~/.darkflow/df obs seen coolify:deploy-lag --kind incident --title "Prod lags <branch>: <short sha> not deployed"`; on `file-task` → `~/.darkflow/df task create --title "Prod lags <branch>: <short sha> not deployed" --source infra --priority critical --status approved --obs coolify:deploy-lag --body "<deployed sha, missing sha + age, likely a missed webhook>"`. Do not deploy it yourself.

Language for all tasks and output: the `language` value from `.darkflow.d/state/config.json`.

## Guardrails

- Never trigger a new deployment — this is a passive check.
- Never expose secrets from deployment output — redact anything that looks like a key/token.
