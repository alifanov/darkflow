---
description: Check the site is really up (DNS, HTTP status, page body); file an auto-approved critical task when it is not.
allowed-tools: Bash, Read, Write, Edit, Glob, Grep, WebFetch, WebSearch
---

Check whether this project's website is actually up: resolve DNS, hit the URL, verify the HTTP status is healthy, and confirm the page really loads (not a blank/error/maintenance page). If the site is **down or broken**, create an auto-approved critical-priority task so `fix-issues` picks it up immediately and restores it.

This is an **active health check**: when the site is healthy it does nothing but write a snapshot. When the site is broken it files a critical, auto-approved task describing exactly what failed (DNS, HTTP status, or empty/error body) so the fix can start without waiting for human triage.

> **Note — cheap pre-flight.** The dispatcher (`darkflow-run.sh`) runs a fast bash `curl` probe *before* launching this agent. On the common happy path (site returns 2xx with a real body) it writes the snapshot + metrics itself and **skips this agent entirely** — so on healthy runs you are not invoked at all. This agent runs only when the probe finds the site down/broken or can't decide (no `site_url`, DNS failure, etc.). When you *are* invoked, perform the full check below from scratch (the probe is only a coarse filter) and file the issue.

## Step 1 — Read project config

Load the project config (contract in `.darkflow.d/claude.md` → *Project config*). Uses: `domain`, `language`.

## Step 2 — Resolve the URL to check

If `domain` is set, use it. Otherwise, auto-discover the production URL from the project (first match wins):

- Coolify: `coolify app list` then the app's FQDN/domain (if the `coolify` CLI is configured)
- `vercel.json` / `.vercel/project.json` production domain
- `netlify.toml` site URL
- `CNAME` file (GitHub Pages custom domain)
- `package.json` → `homepage`
- A production URL stated in `README.md` or `docs/`

If a URL is found this way, use it for this run and say in the output that `domain` should be set in the Web UI.

If no URL can be determined at all, **do not create an issue**. Output `uptime-check: no site_url configured and none discoverable — skipping` and still write the snapshot (Step 5) noting that the target is unknown. Done.

## Step 3 — Run the checks

Run these in order against the resolved URL. Stop classifying at the first failure but gather enough detail to describe it.

**3a. DNS resolution**

```bash
host_only=$(printf '%s' "$URL" | sed -E 's#^https?://##; s#/.*$##; s#:.*$##')
getent hosts "$host_only" 2>/dev/null || nslookup "$host_only" 2>/dev/null || host "$host_only" 2>/dev/null
```

If the hostname does not resolve → status **down**, reason `dns` (DNS does not resolve — domain expired, misconfigured, or DNS provider down).

**3b. HTTP response**

```bash
curl -sS -A "darkflow-uptime/1.0" -L --max-time 25 \
  -o /tmp/uptime_body.html \
  -w 'http_code=%{http_code} time_total=%{time_total} final_url=%{url_effective}\n' \
  "$URL"
```

- curl exits non-zero (connection refused, TLS failure, timeout) → status **down**, reason `connection` (capture curl's error: refused / TLS / timeout).
- Final `http_code` is `5xx` → status **down**, reason `http_5xx`.
- Final `http_code` is `4xx` → status **down**, reason `http_4xx` (404/403 on the root usually means a broken deploy or misrouted domain).
- `http_code` is `2xx` (or `3xx` that resolved to a `2xx`) → continue to 3c.
- `time_total` > 10s but `2xx` → note as **degraded** (slow), reason `slow` — do not file a critical issue for slowness alone; record it in the snapshot.

**3c. Page actually loads**

Inspect `/tmp/uptime_body.html`:
- Body is empty or < 200 bytes → status **down**, reason `empty_body`.
- Body contains an obvious failure marker (case-insensitive): `Bad Gateway`, `Gateway Timeout`, `Service Unavailable`, `no available server` / `no server available` (Traefik/Coolify when the backend is down — note these can come with an HTTP **200**), `Application error`, `This site can't be reached`, default `Welcome to nginx`, an unstyled framework error stack, or a maintenance page when none is expected → status **down**, reason `error_page` (quote the marker found).
- Otherwise → continue to 3d. Note the `<title>` for the snapshot.

**3d. Project probe (optional)**

If `.darkflow.d/uptime-probe.sh` exists and is executable, run it from the project root. Exit `0` → status **ok**. Non-zero → status **down**, reason `probe`, observed = its stdout (e.g. prod lagging the base branch, CI runner offline). Re-run it once before filing to rule out a blip. The fix plan comes from the message, not a redeploy guess — e.g. a lagging deploy: check the CI runner and the deploy job, then trigger the deploy.

## Step 4 — File a critical task if down

Only when status is **down**:

Report it first: `~/.darkflow/df obs list` once, then `~/.darkflow/df obs seen uptime:<check> --kind incident --title "<title>" --note "<observed>"` (`<check>` = the failed check: `dns`, `connection`, `http_5xx`, `http_4xx`, `empty_body`, `error_page`, `probe`; reuse an existing key). A site down is always an `incident`. Decision per `docs/agent-workflow.md` → *Observations*: `linked` → comment the new timestamp/details on that task (#N), do not open another; `file-task` → create it with `--obs uptime:<check>`.

Create the task **auto-approved** so `fix-issues` acts immediately:

- `--source uptime --priority critical --status approved`
- Title: action-oriented — e.g. "Site down: <host> returns 502" / "Site down: <host> DNS does not resolve" / "Site down: <host> serves empty page"
- Body:
  ```
  ## What's broken
  <URL> is unreachable / broken as of <timestamp>.
  - Check that failed: <dns | connection | http_5xx | http_4xx | empty_body | error_page | probe>
  - Observed: <http_code, curl error, or marker text>

  ## Plan
  - [ ] 1. <best-effort hypothesis: redeploy, fix DNS, restart container, fix routing, renew cert>
        Investigate the deploy/infra first; if the fix needs credentials or infrastructure
        access that isn't available, escalate to `needs-human`.
  - [ ] 2. <next step, if the fix needs one>

  ## Acceptance criteria
  - [ ] <URL> returns HTTP 200 and the page renders expected content
  - [ ] uptime-check passes on the next run
  ```

Create with:
```bash
~/.darkflow/df task create --title "<title>" --source uptime \
  --priority critical --status approved --obs uptime:<check> --body "$(cat <<'EOF'
<body as above>
EOF
)"
```

Security-style auto-approval applies: a down production site is an emergency. `fix-issues` runs its normal quality checks and escalates to `needs-human` if the fix requires secret rotation or infrastructure changes it can't perform.

Language for all tasks and output: the `language` value from `.darkflow.d/state/config.json`.

## Step 5 — Write snapshot and metrics

Append a `## Uptime` section to today's daily log, `docs/logs/$(date +%F).md` — create the
file if it is not there yet, and never touch a section another routine wrote.

**Found nothing? Append nothing.** No section, no "all clear" line. Silence is the clean
result, and the observation threshold counts on it (see `.darkflow.d/claude.md`).

```markdown
## Uptime

**Target:** <URL or "unknown">

### Checks
| Time | DNS | HTTP code | Body | Latency | Result | Issue |
|---|---|---|---|---|---|---|
| HH:MM | ok/fail | 200 | ok/empty/error | 1.2s | ok / down / degraded | #N |

### Notes
<reason on failure; page <title> on success; recurring outages if seen in prior snapshots>
```

Save a snapshot so the Dark Flow worker can forward it to the web UI.

Write `.darkflow.d/state/metrics/uptime.json` (create parent directories if needed):

```json
{
  "url":        "<URL or empty>",
  "httpCode":   <integer or 0>,
  "latencyMs":  <integer>,
  "status":     "ok" | "degraded" | "down"
}
```

The worker will pick up this file on its next sync. You do not need to update any HTML files.
