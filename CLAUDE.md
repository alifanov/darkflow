# CLAUDE.md — Dark Flow

Dark Flow is a workflow installer for AI-assisted development projects.

> **Never start, restart, or relaunch the global worker yourself — always ask the user to do it from their own terminal.** The worker's `claude`/`codex` engine authenticates from the user's interactive/login session (keychain / env credentials that a Claude Code session does **not** have). A worker you launch inherits your credential-less environment, so every routine fails with `Not logged in · Please run /login` until the user relaunches it themselves. This holds even for `launchctl bootstrap`/`kickstart` — loading a launchd agent still needs to happen from the user's own session for keychain access to work. A running worker also holds the old script in memory, so after a self-update tell the user to restart it:
> ```bash
> # the USER runs this in their own terminal:
> make web-screen       # THE way to run the webapp: detached screen session `dfweb`, auto-restart, cmux buttons work
> make reload           # restarts the worker under launchd (+ rebuilds the webapp in screen, else under launchd if set up)
> make web-launchd      # webapp under launchd: survives reboot, but the cmux buttons don't work
> make web              # webapp in the current tab (cmux buttons work; dies with the tab)
> # or, if the worker is still a bare background process (pre-launchd):
> pkill -f ~/.darkflow/darkflow-run.sh
> nohup /usr/local/bin/bash ~/.darkflow/darkflow-run.sh >/dev/null 2>> ~/.darkflow/worker.err.log &
> ```
> **Give the owner `make web-screen` to (re)start the webapp — not `make web-launchd`** (owner, 2026-12-08: without it «Open in cmux» does not work). cmux's control socket rejects launchd-detached processes ("Broken pipe"), so under launchd the buttons create no workspace; the screen session is still the user's own session and restarts itself after any death. It does not survive a reboot — after one, the owner runs `make web-screen` again. Loading it is the user's action too (same keychain/session reason as the worker). Never stop a process by pattern (`pkill -f`): kill the exact PID from `/usr/sbin/lsof -ti tcp:PORT -sTCP:LISTEN`.
> Stopping/killing the worker on request is fine (no credentials needed). Starting or restarting it is always the user's action — do not run it for them, not even in the background, not even when explicitly asked to "restart it"; instead, print the command above and ask them to run it.
>
> **A restart is only needed when the worker's own script changes.** Config edits — routine cron, model, enabled — take effect on the next tick without one: each tick `set_project()` re-fetches `/api/projects/by-repo` into `.darkflow.d/state/config.json`, so schedules are never cached in memory. Don't ask the user to reload after a schedule change.

## What's in this repo

```
install.sh              ← main installer AND upgrader (the only script in the repo)
docker-compose.yml      ← runs the web UI + Postgres database
checklist.yml           ← INSTALLER checklist: which artifacts a project must have.
                          Verified + auto-fixed by install.sh. Unrelated to the
                          product-readiness checklists in templates/darkflow/checklists/
docs/                   ← project documentation
webapp/                 ← Next.js web app (projects list, issue triage, approve/reject)
  prisma/               ← database schema and migrations (Postgres via Prisma)
  src/app/              ← App Router pages and API routes
  src/components/       ← shared React components (ProjectRow, LogRow, etc.)
  src/lib/              ← prisma client, darkflow-version helper, routines.ts (routine catalog — single source of truth)
templates/
  darkflow/             ← global worker + helpers (darkflow-run.sh, get-config.sh, mailbox/ → ~/.darkflow/)
  darkflow/checklists/  ← product-readiness checklists by group → ~/.darkflow/checklists/ (read by checklist-review)
  docs/                 ← generic docs structure templates
  .github/              ← GitHub issue template (darkflow/recommendation.yml)
  .claude/commands/     ← slash commands installed into user scope (~/.claude/commands/darkflow/)
README.md               ← user-facing documentation
VERSION                 ← semver, bumped on every release
```

## Running locally

Copy `.env.example` to `.env` before first run.

The webapp now runs as a **host process** (not in Docker) so it can launch host-side
`cmux` + Claude sessions from the UI. Only Postgres runs in Docker:

```bash
docker compose up -d        # starts Postgres only (port 5432 published to host)
cd webapp && pnpm install
pnpm build && PORT=5555 pnpm start   # UI at http://localhost:5555 (reads DATABASE_URL → localhost:5432)
```

The webapp reads `DATABASE_URL` from `webapp/.env` (defaults to
`postgresql://darkflow:darkflow@localhost:5432/darkflow`).

To run the webapp in Docker anyway (no `cmux` launch button), use the `docker` profile:

```bash
docker compose --profile docker up -d   # webapp at http://localhost:5555
```

### Make targets (shorthand for docker compose)

```bash
make up          # = docker compose up -d
make down        # stop all services
make logs        # tail all logs
make db-shell    # open psql shell in Postgres container
make help        # list all targets
```

For webapp development (hot reload):
```bash
cd webapp
pnpm install
pnpm dev                    # http://localhost:3000
```

### Database / Prisma

```bash
cd webapp
pnpm exec prisma migrate dev --name <description>   # create + apply migration
pnpm exec prisma studio                              # visual DB browser
```

Migrations live in `webapp/prisma/migrations/`. Never delete or truncate data — always ask before destructive migrations.

## Deploying webapp changes

The webapp runs on the host, so after any change to files under `webapp/` rebuild and
restart the host process:

```bash
cd webapp && pnpm build && PORT=5555 pnpm start
```

(If you run the webapp via the `docker` profile instead, use
`docker compose --profile docker up -d --build`.)

## Working on this repo

**Web UI language exception:** the Dark Flow webapp (`webapp/`) UI copy is **Russian** — owner's
decision 2026-12-02 (redesign, `docs/state/spec/ui-redesign-plan.md`). This overrides "Product
language: English" for the webapp only; code, identifiers, comments, logs and the templates
installed into other projects stay English.

When improving the workflow templates, edit files in `templates/docs/` — those are what gets installed into other projects.

When the installer logic changes, test it locally:
```bash
mkdir /tmp/test-project && cd /tmp/test-project && git init
bash /path/to/darkflow/install.sh --name "Test Project" --no-labels
```

After changes, always verify the install script runs end-to-end without errors.

**After every task — mandatory steps (in order):**
1. Bump `VERSION` (patch for fixes/copy, minor for new features or template changes, major for breaking installer changes)
2. Add a `CHANGELOG.md` entry under a new `## [X.Y.Z] — YYYY-MM-DD` heading
3. Commit and push everything (VERSION, CHANGELOG.md, and all changed files) in one go

Never skip the version bump — the install one-liner fetches raw files from `main`, so the version must always reflect the current state.

## Releases

No build process — just commit and push. The install one-liner fetches from `main` branch raw files via GitHub CDN.

After every change, bump the version in `VERSION` (semver: patch for fixes/copy, minor for new features or template changes, major for breaking installer changes).

@.darkflow.d/claude.md
