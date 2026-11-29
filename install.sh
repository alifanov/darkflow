#!/usr/bin/env bash
# Dark Flow — installer, updater, and verifier.
# One command for all scenarios: fresh install, update, and repair.
#
# New project:       bash install.sh
# Existing project:  bash install.sh  (auto-detects installed version)
# One-liner:         curl -fsSL https://raw.githubusercontent.com/alifanov/darkflow/main/install.sh -o /tmp/darkflow-install.sh && bash /tmp/darkflow-install.sh
# All modules:       bash install.sh --all
# Silent/CI:         bash install.sh --yes
# Preview changes:   bash install.sh --dry-run
# Re-apply all:      bash install.sh --force

set -euo pipefail

DARKFLOW_REPO="https://raw.githubusercontent.com/alifanov/darkflow/main"
TARGET_DIR="${PWD}"
PROJECT_NAME=""
LANGUAGE=""
MAIN_BRANCH=""
MERGE_STRATEGY=""
SKIP_CLAUDE_SNIPPET=false
FORCE=false
DRY_RUN=false
NON_INTERACTIVE=false
SELF_UPDATE=false
WEBAPP_URL_SET=false

MOD_ANALYTICS=""
MOD_OBSERVABILITY=""
MOD_GSC=""
MOD_ADS=""
MOD_COOLIFY=""
MOD_ARCH_REVIEW=""
MOD_MAILBOX=""
MOD_DOCS_AUDIT=""
MOD_IMPECCABLE=""
MOD_CI_GATE=""

OBS_TOOL=""
OBS_URL=""
OBS_API_KEY=""
MAILBOX_IMAP_HOST=""
MAILBOX_IMAP_PORT=""
MAILBOX_IMAP_USER=""
MAILBOX_IMAP_PASSWORD=""
MAILBOX_SMTP_HOST=""
MAILBOX_SMTP_PORT=""
MAILBOX_SMTP_USER=""
MAILBOX_SMTP_PASSWORD=""
OP_API_URL=""
OP_CLIENT_ID=""
OP_CLIENT_SECRET=""
OP_PROJECT_ID=""
WEBAPP_URL="http://localhost:5555"

BOLD="\033[1m"
GREEN="\033[0;32m"
YELLOW="\033[0;33m"
CYAN="\033[0;36m"
DIM="\033[2m"
RED="\033[0;31m"
RESET="\033[0m"

info()    { echo -e "${CYAN}▸ $*${RESET}"; }
success() { echo -e "${GREEN}✓ $*${RESET}"; }
warn()    { echo -e "${YELLOW}⚠ $*${RESET}"; }
skip()    { echo -e "${DIM}  skip: $*${RESET}"; }
header()  { echo -e "\n${BOLD}$*${RESET}"; }
changed() { echo -e "${YELLOW}↻ $*${RESET}"; }
dim()     { echo -e "${DIM}  $*${RESET}"; }

# ── Argument parsing ──────────────────────────────────────────────────────────

while [[ $# -gt 0 ]]; do
  case "$1" in
    --name)               PROJECT_NAME="$2"; shift 2 ;;
    --lang)               LANGUAGE="$2"; shift 2 ;;
    --no-claude)          SKIP_CLAUDE_SNIPPET=true; shift ;;
    --force)              FORCE=true; shift ;;
    --dry-run)            DRY_RUN=true; shift ;;
    --target)             TARGET_DIR="$2"; shift 2 ;;
    --all)                NON_INTERACTIVE=true
                          MOD_ANALYTICS=true; MOD_OBSERVABILITY=true; MOD_GSC=true
                          MOD_ADS=true; MOD_COOLIFY=true
                          MOD_ARCH_REVIEW=true; MOD_MAILBOX=true
                          MOD_DOCS_AUDIT=true; MOD_IMPECCABLE=true
                          shift ;;
    --with-analytics)     MOD_ANALYTICS=true; shift ;;
    --with-observability) MOD_OBSERVABILITY=true; shift ;;
    --with-seo|--with-gsc) MOD_GSC=true; shift ;;
    --with-ads)           MOD_ADS=true; shift ;;
    --with-coolify)       MOD_COOLIFY=true; shift ;;
    --no-analytics)       MOD_ANALYTICS=false; shift ;;
    --no-observability)   MOD_OBSERVABILITY=false; shift ;;
    --no-seo|--no-gsc)    MOD_GSC=false; shift ;;
    --no-ads)             MOD_ADS=false; shift ;;
    --no-coolify)         MOD_COOLIFY=false; shift ;;
    --with-arch-review)   MOD_ARCH_REVIEW=true; shift ;;
    --no-arch-review)     MOD_ARCH_REVIEW=false; shift ;;
    --with-mailbox)       MOD_MAILBOX=true; shift ;;
    --no-mailbox)         MOD_MAILBOX=false; shift ;;
    --with-docs-audit)       MOD_DOCS_AUDIT=true; shift ;;
    --no-docs-audit)         MOD_DOCS_AUDIT=false; shift ;;
    --with-impeccable)       MOD_IMPECCABLE=true; shift ;;
    --no-impeccable)         MOD_IMPECCABLE=false; shift ;;
    # retired modules — accepted and ignored so old command lines keep working;
    # fallow folded into arch-review (C2), claude-update / product-overview dropped
    --with-fallow)           MOD_ARCH_REVIEW=true; shift ;;
    --no-fallow|--with-claude-update|--no-claude-update|--with-product-overview|--no-product-overview)
                             shift ;;
    --obs-tool)           OBS_TOOL="$2"; shift 2 ;;
    --obs-url)            OBS_URL="$2"; shift 2 ;;
    --obs-api-key)        OBS_API_KEY="$2"; shift 2 ;;
    --webapp-url)         WEBAPP_URL="$2"; WEBAPP_URL_SET=true; shift 2 ;;
    --self-update)        SELF_UPDATE=true; NON_INTERACTIVE=true; shift ;;
    --branch)             MAIN_BRANCH="$2"; shift 2 ;;
    --merge-pr)           MERGE_STRATEGY="pr"; shift ;;
    --merge-direct)       MERGE_STRATEGY="direct"; shift ;;
    -y|--yes)             NON_INTERACTIVE=true; shift ;;
    -h|--help)
      echo "Usage: install.sh [OPTIONS]"
      echo ""
      echo "Works on both new and existing Dark Flow projects. Automatically detects"
      echo "whether to perform a fresh install or an update based on the installed version."
      echo ""
      echo "Options:"
      echo "  --name NAME           Project name (default: directory name)"
      echo "  --lang LANGUAGE       Communication language for issues/comments/chat; product stays English (default: English)"
      echo "  --all                 Enable all optional modules non-interactively"
      echo "  -y, --yes             Accept defaults non-interactively (no optional modules)"
      echo "  --dry-run             Show what would change without applying anything"
      echo "  --force               Overwrite locally-modified files; skip version check"
      echo "  --with-analytics      Include analytics module (OpenPanel)"
      echo "  --with-observability  Include observability module (SigNoz/Datadog)"
      echo "  --with-seo            Include SEO module (audit + Google Search Console)"
      echo "  --with-ads            Include paid ads module (Google Ads/Meta)"
      echo "  --with-coolify        Include Coolify deployment monitoring"
      echo "  --with-arch-review    Weekly architecture review (improve-codebase-architecture + fallow skills)"
      echo "  --with-docs-audit     Weekly docs <-> code drift check routine"
      echo "  --with-impeccable     Weekly design + UX routines (impeccable skill)"
      echo "  --branch NAME         Main branch name (default: main)"
      echo "  --merge-direct        Fix tasks by committing directly to main branch (default)"
      echo "  --merge-pr            Fix tasks via pull requests"
      echo "  --no-claude           Skip CLAUDE.md creation"
      echo "  --target DIR          Install into DIR instead of current directory"
      echo "  --self-update         Refresh only the global worker + user-scope commands (no project work)"
      exit 0
      ;;
    *) warn "Unknown argument: $1"; shift ;;
  esac
done

# ── Resolve source (local repo clone vs remote) ───────────────────────────────

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || echo "")"
if [[ -n "$SCRIPT_DIR" && -f "$SCRIPT_DIR/templates/docs/agent-workflow.md" ]]; then
  USE_LOCAL=true
  SOURCE_DIR="$SCRIPT_DIR/templates"
else
  USE_LOCAL=false
  SOURCE_DIR=""
fi

cd "$TARGET_DIR"

# ── Core helpers ──────────────────────────────────────────────────────────────

fetch_raw() {
  local path="$1"
  if [[ "$USE_LOCAL" == true ]]; then
    cat "$SCRIPT_DIR/$path" 2>/dev/null || true
  else
    curl -fsSL "${DARKFLOW_REPO}/${path}?t=$(date +%s)" 2>/dev/null || true
  fi
}

# Cached project config JSON fetched from the Web UI (the DB is the source of
# truth — there is no local .darkflow anymore). Populated lazily by read_config.
_DF_CFG_JSON=""
_DF_CFG_FETCHED=false

_fetch_project_config_json() {
  $_DF_CFG_FETCHED && return 0
  _DF_CFG_FETCHED=true
  _fetch_project_config_live
  # Web UI unreachable → fall back to the cached copy of the last successful
  # fetch. Without it an offline re-install regenerates claude.md from the
  # defaults (English / direct) and silently drops the project's real settings.
  if [[ -z "$_DF_CFG_JSON" && -f ".darkflow.d/state/config.json" ]] && command -v jq &>/dev/null; then
    local cached; cached=$(cat .darkflow.d/state/config.json 2>/dev/null || true)
    jq -e '.id' >/dev/null 2>&1 <<< "$cached" && _DF_CFG_JSON="$cached"
  fi
  return 0
}

_fetch_project_config_live() {
  command -v curl &>/dev/null || return 0
  command -v jq   &>/dev/null || return 0
  command -v gh   &>/dev/null || return 0
  local wu ru enc resp
  wu=$(grep '^webapp_url=' "$HOME/.darkflow/config" 2>/dev/null | head -1 | cut -d= -f2- || true)
  [[ -n "$wu" ]] || return 0
  ru=$(gh repo view --json url -q .url 2>/dev/null || true)
  [[ -n "$ru" ]] || return 0
  enc=$(python3 -c "import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1],safe=''))" "$ru" 2>/dev/null \
    || printf '%s' "$ru" | sed 's|:|%3A|g; s|/|%2F|g')
  resp=$(curl -fsS --max-time 5 "${wu}/api/projects/by-repo?repoUrl=${enc}" 2>/dev/null) || return 0
  [[ "${resp:0:1}" == "{" ]] || return 0
  jq -e '.id' >/dev/null 2>&1 <<< "$resp" || return 0
  _DF_CFG_JSON="$resp"
}

# Read a project setting from the Web UI (DB). webapp_url comes from the global
# config; everything else maps the legacy snake_case key to the API's camelCase.
read_config() {
  local key="$1" default="${2:-}" jqexpr v
  if [[ "$key" == "webapp_url" ]]; then
    v=$(grep '^webapp_url=' "$HOME/.darkflow/config" 2>/dev/null | head -1 | cut -d= -f2- || true)
    [[ -n "$v" ]] && { echo "$v"; return; } || { echo "$default"; return; }
  fi
  _fetch_project_config_json
  [[ -n "$_DF_CFG_JSON" ]] || { echo "$default"; return; }
  case "$key" in
    name)               jqexpr='.name' ;;
    slug)               jqexpr='.slug' ;;
    domain)             jqexpr='.domain' ;;
    branch)             jqexpr='.branch' ;;
    language)           jqexpr='.language' ;;
    merge_strategy)     jqexpr='.mergeStrategy' ;;
    min_priority)       jqexpr='.minPriority' ;;
    modules)            jqexpr='(.modules // []) | join(",")' ;;
    obs_tool)           jqexpr='.obsTool' ;;
    obs_url)            jqexpr='.obsUrl' ;;
    *)                  echo "$default"; return ;;
  esac
  v=$(jq -r "${jqexpr} // empty" <<< "$_DF_CFG_JSON" 2>/dev/null)
  [[ -n "$v" && "$v" != "null" ]] && echo "$v" || echo "$default"
}

# Is this project already registered in the Web UI (DB)?
project_registered() {
  _fetch_project_config_json
  [[ -n "$_DF_CFG_JSON" ]]
}

detect_os() {
  case "$(uname)" in
    Darwin) echo "macos" ;;
    Linux)  echo "linux" ;;
    *)      echo "other" ;;
  esac
}
DETECTED_OS=$(detect_os)

project_slug() {
  echo "${PROJECT_NAME}" | tr '[:upper:]' '[:lower:]' | tr -cs 'a-z0-9' '-' | sed 's/^-*//;s/-*$//'
}

# ── Global worker bootstrap (one worker for every project) ────────────────────
# Dark Flow now runs a single host-side worker (~/.darkflow/darkflow-run.sh) that
# services every project, plus user-scope slash commands so they exist in all
# projects automatically. These artifacts are machine-global, not per-project.

GLOBAL_DIR="$HOME/.darkflow"
USER_CMD_DIR="$HOME/.claude/commands/darkflow"

# The worker requires a modern bash (the script uses bash 4+ syntax). macOS ships
# /bin/bash 3.2, which can't even parse it, so the launchd agent must run under the
# same bash that runs this installer (typically Homebrew's bash 5 on PATH).
BASH_BIN="$(command -v bash 2>/dev/null || echo /bin/bash)"

# Every slash command Dark Flow ships, installed once into user scope as a
# superset — the per-project routine schedule (in the Web UI) gates which actually
# run, and an unused slash command is harmless.
ALL_DF_COMMANDS=(
  add-issue install self-update fix-issues analytics-review observability-check
  seo-check ads-review coolify-check-deployment security-audit
  architecture-review update-config docs-audit
  build-optimization uptime-check check-design check-ux
  mailbox-check fix-ci-issue web-vitals checklist-review
  submit-to-directories verify-task plan-hypotheses retro
)

# Readiness checklist groups, fetched into ~/.darkflow/checklists/. Read by the
# checklist-review command; kept global (not per project) so every product is
# scored against the same, versioned list.
ALL_DF_CHECKLISTS=(code architecture ux seo ads security analytics ops)

# Commands Dark Flow used to ship. Deleted from user scope on every run — a
# leftover file keeps showing up in the /darkflow: menu, and (A9) a schedule that
# outlives its command has the worker firing `claude -p "/darkflow:<gone>"` forever.
RETIRED_DF_COMMANDS=(
  claude-md-update product-overview csp-setup grill
  vulnerability-check code-health design-audit design-critique design-harden
  gsc-check
)

# Fetch a template (local clone or remote) to dest, always overwriting.
gb_fetch() {
  local rel="$1" dest="$2" tmp
  mkdir -p "$(dirname "$dest")"
  # Write beside, then rename: a running worker is bash reading darkflow-run.sh as it
  # executes, and overwriting that file in place can make it run a half-old, half-new
  # script mid-tick. mv gives the new content a new inode; the running process keeps
  # the old one until `make reload`. A failed download leaves the old file untouched.
  tmp="${dest}.tmp.$$"
  if [[ "$USE_LOCAL" == true ]]; then
    cp "$SOURCE_DIR/$rel" "$tmp"
  else
    curl -fsSL "${DARKFLOW_REPO}/templates/${rel}?t=$(date +%s)" -o "$tmp"
  fi && mv -f "$tmp" "$dest" || { rm -f "$tmp"; return 1; }
}

install_global_worker() {
  [[ "$DRY_RUN" == true ]] && { info "Would install global worker at ${GLOBAL_DIR}/darkflow-run.sh"; return; }
  mkdir -p "$GLOBAL_DIR"
  gb_fetch "darkflow/darkflow-run.sh" "${GLOBAL_DIR}/darkflow-run.sh"
  chmod +x "${GLOBAL_DIR}/darkflow-run.sh"
  success "Installed global worker at ${GLOBAL_DIR}/darkflow-run.sh"
}

install_user_commands() {
  [[ "$DRY_RUN" == true ]] && { info "Would install slash commands into ${USER_CMD_DIR}/"; return; }
  mkdir -p "$USER_CMD_DIR"
  gb_fetch ".claude/commands/darkflow.md" "$HOME/.claude/commands/darkflow.md" \
    || warn "Could not fetch root command (darkflow.md)"
  local c
  for c in "${ALL_DF_COMMANDS[@]}"; do
    gb_fetch ".claude/commands/darkflow/${c}.md" "${USER_CMD_DIR}/${c}.md" \
      || warn "Could not fetch command: ${c}"
  done
  success "Installed ${#ALL_DF_COMMANDS[@]} slash commands into ${USER_CMD_DIR}/"

  local _gone=()
  for c in "${RETIRED_DF_COMMANDS[@]}"; do
    [[ -f "${USER_CMD_DIR}/${c}.md" ]] && { rm -f "${USER_CMD_DIR}/${c}.md"; _gone+=("$c"); }
  done
  [[ ${#_gone[@]} -gt 0 ]] && success "Removed retired commands: ${_gone[*]}"
  return 0
}

# Machine-global helper assets: the config fetcher used by every slash command's
# "Step 1", and the mailbox IMAP/SMTP scripts. These used to be copied per project;
# they're global now so projects carry no operational scripts.
install_global_helpers() {
  [[ "$DRY_RUN" == true ]] && { info "Would install global helpers into ${GLOBAL_DIR}/"; return; }
  mkdir -p "$GLOBAL_DIR"
  gb_fetch "darkflow/get-config.sh" "${GLOBAL_DIR}/get-config.sh" \
    && chmod +x "${GLOBAL_DIR}/get-config.sh" \
    || warn "Could not fetch get-config.sh"
  gb_fetch "darkflow/df" "${GLOBAL_DIR}/df" \
    && chmod +x "${GLOBAL_DIR}/df" \
    || warn "Could not fetch df (task CLI)"
  gb_fetch "darkflow/ci-wait.sh" "${GLOBAL_DIR}/ci-wait.sh" \
    && chmod +x "${GLOBAL_DIR}/ci-wait.sh" \
    || warn "Could not fetch ci-wait.sh"

  # OpenPanel read CLI — the analytics-review data source (the OpenPanel MCP server
  # never answers the stdio handshake, so there is no MCP path). The skill dir keeps a
  # symlink so interactive Claude sessions still discover it by description, while the
  # code lives in exactly one place and self-update versions it.
  if gb_fetch "darkflow/openpanel" "${GLOBAL_DIR}/openpanel"; then
    chmod +x "${GLOBAL_DIR}/openpanel"
    mkdir -p "$HOME/.claude/skills/openpanel"
    gb_fetch "darkflow/skills/openpanel/SKILL.md" "$HOME/.claude/skills/openpanel/SKILL.md" \
      || warn "Could not fetch openpanel SKILL.md"
    rm -f "$HOME/.claude/skills/openpanel/openpanel"
    ln -s "${GLOBAL_DIR}/openpanel" "$HOME/.claude/skills/openpanel/openpanel"
  else
    warn "Could not fetch openpanel (analytics CLI)"
  fi
  gb_fetch "darkflow/mailbox/fetch.py" "${GLOBAL_DIR}/mailbox/fetch.py" || warn "Could not fetch mailbox/fetch.py"
  gb_fetch "darkflow/mailbox/send.py"  "${GLOBAL_DIR}/mailbox/send.py"  || warn "Could not fetch mailbox/send.py"

  # Readiness checklists. Raw GitHub has no globbing, so the group list is explicit.
  local g
  mkdir -p "${GLOBAL_DIR}/checklists"
  for g in "${ALL_DF_CHECKLISTS[@]}"; do
    gb_fetch "darkflow/checklists/${g}.yml" "${GLOBAL_DIR}/checklists/${g}.yml" \
      || warn "Could not fetch checklist: ${g}"
  done

  # Directory catalog read by submit-to-directories. Global for the same reason as
  # the checklists: one versioned list, every product submitted from it.
  gb_fetch "darkflow/directories.csv" "${GLOBAL_DIR}/directories.csv" \
    || warn "Could not fetch directories.csv"

  success "Installed global helpers (get-config.sh, ci-wait.sh, openpanel, mailbox, ${#ALL_DF_CHECKLISTS[@]} checklists, directories.csv) into ${GLOBAL_DIR}/"
}

# Write ~/.darkflow/config (webapp_url + version). Preserves a custom webapp_url
# across updates — only --webapp-url overrides it.
write_global_config() {
  [[ "$DRY_RUN" == true ]] && return
  mkdir -p "$GLOBAL_DIR"
  local cfg="${GLOBAL_DIR}/config" existing_url url
  existing_url=$(grep "^webapp_url=" "$cfg" 2>/dev/null | head -1 | cut -d= -f2- || true)
  if [[ "$WEBAPP_URL_SET" == true ]]; then
    url="$WEBAPP_URL"
  elif [[ -n "$existing_url" ]]; then
    url="$existing_url"
  else
    url="$WEBAPP_URL"
  fi
  {
    echo "# Dark Flow global worker config — managed by install.sh"
    echo "webapp_url=${url}"
    echo "version=${LATEST_VERSION}"
  } > "$cfg"

  # Seed a credentials template the worker sources on launch. launchd does NOT
  # read ~/.zshrc, so the interactive login token the user's terminal `claude`
  # uses is invisible to the worker — routines fail with "Not logged in". The
  # user fills this file in by hand; we never write the secret for them.
  local envf="${GLOBAL_DIR}/env"
  if [[ ! -f "$envf" ]]; then
    {
      echo "# Dark Flow worker credentials — sourced by darkflow-run.sh on launch."
      echo "# launchd does not read ~/.zshrc, so put the engine login token here."
      echo "# export CLAUDE_CODE_OAUTH_TOKEN=..."
    } > "$envf"
    chmod 600 "$envf"
  fi
}

# Build a PATH for launchd agents (they do NOT inherit the login shell's PATH).
# Prepends the dirs holding `claude` and `node` so the worker's engine resolves.
# Best-effort: on a Mac where `node` is an x86_64/Rosetta build the operator may
# need to point PATH at an arm64 (nvm) node by hand — the plist comment says so.
_launchd_path() {
  local base="/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin" prefix="" bin d
  # Every binary the worker shells out to, not just the engines: gh (ci-watch's
  # GitHub Actions probe, repo-url fallback), jq (config + task parsing),
  # python3 (process-group isolation), pnpm/ruff (ci-watch's local lint). A tool
  # missing from launchd's PATH does not error — the routine that needs it takes
  # its "not available" branch and reports a state it never observed.
  for bin in claude codex node gh jq python3 pnpm ruff; do
    d="$(command -v "$bin" 2>/dev/null || true)"
    [[ -n "$d" ]] || continue
    d="$(cd "$(dirname "$d")" && pwd)"
    [[ ":${base}:${prefix}" == *":${d}:"* ]] || prefix+="${d}:"
  done
  printf '%s%s' "$prefix" "$base"
}

# Generate launchd agents (macOS) so `make reload` / `launchctl bootstrap` can
# supervise the worker (and, inside the Dark Flow repo, the webapp). Writing the
# file does NOT start anything — Dark Flow still never auto-starts the worker; the
# operator bootstraps it themselves so it inherits their keychain/login session.
# Create-if-missing: never clobber a hand-tuned plist.
write_launchd_plists() {
  [[ "$DETECTED_OS" == "macos" ]] || return 0
  local la="$HOME/Library/LaunchAgents"; mkdir -p "$la"
  local ld_path; ld_path="$(_launchd_path)"

  local wplist="$la/com.darkflow.worker.plist"
  local wcontent
  wcontent=$(cat <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>Label</key>
	<string>com.darkflow.worker</string>
	<key>WorkingDirectory</key>
	<string>${HOME}</string>
	<!-- PATH must reach node + claude/codex; adjust if node is an x86_64/Rosetta build. -->
	<key>ProgramArguments</key>
	<array>
		<string>/bin/sh</string>
		<string>-c</string>
		<string>echo "=== up \$(date) (launchd) ===" &gt;&gt; ${GLOBAL_DIR}/worker.out.log; exec ${BASH_BIN} ${GLOBAL_DIR}/darkflow-run.sh</string>
	</array>
	<key>EnvironmentVariables</key>
	<dict>
		<key>PATH</key>
		<string>${ld_path}</string>
	</dict>
	<key>RunAtLoad</key>
	<true/>
	<key>KeepAlive</key>
	<true/>
	<key>StandardOutPath</key>
	<string>${GLOBAL_DIR}/worker.out.log</string>
	<key>StandardErrorPath</key>
	<string>${GLOBAL_DIR}/worker.err.log</string>
</dict>
</plist>
EOF
)
  if [[ ! -f "$wplist" ]]; then
    printf '%s\n' "$wcontent" > "$wplist"
    success "Wrote launchd agent ${wplist}"
  elif [[ "$(cat "$wplist" 2>/dev/null)" != "$wcontent" ]]; then
    # Still create-if-missing — a hand-tuned plist is never clobbered. But the
    # silence was the problem: a plist written before the operator installed a
    # modern bash still names /bin/bash (3.2 on macOS), which cannot even parse
    # darkflow-run.sh, so every launchd run dies with a syntax error and nothing
    # in the install output says why. Same for a PATH that predates a new tool.
    printf '%s\n' "$wcontent" > "${wplist}.new"
    warn "Existing launchd agent differs from what this install would generate — keeping yours."
    dim  "  current:   ${wplist}"
    dim  "  generated: ${wplist}.new"
    dim  "  Check the interpreter and PATH lines; this install would use:"
    dim  "    ${BASH_BIN}"
    dim  "    ${ld_path}"
    dim  "  To adopt the generated one:"
    dim  "    mv ${wplist}.new ${wplist} && launchctl kickstart -k gui/\$(id -u)/com.darkflow.worker"
  fi

  # NOTE: no launchd agent for the webapp. cmux's control socket rejects
  # launchd-detached processes ("Broken pipe, errno 32"), so the dashboard's cmux
  # launch buttons would silently create no workspace. The webapp must run in the
  # operator's interactive session — `make web` (or `cd webapp && PORT=5555 pnpm start`).
  # Remove any stale web plist from an older install so nothing re-supervises it.
  local webplist="$la/com.darkflow.web.plist"
  if [[ -f "$webplist" ]]; then
    launchctl bootout "gui/$(id -u)/com.darkflow.web" 2>/dev/null || true
    rm -f "$webplist"
    success "Removed obsolete launchd agent ${webplist} (webapp now runs interactively — see \`make web\`)"
  fi
}

# Dark Flow never auto-starts the worker — the operator starts it themselves so
# it inherits their keychain/login session. install.sh writes the launchd agents
# (create-if-missing) but leaves loading them to the operator.
worker_start_help() {
  [[ "$DRY_RUN" == true ]] && { info "Would write launchd agents + print worker start instructions"; return; }
  write_launchd_plists
  info "Start the global worker yourself (services every project; never auto-started):"
  if [[ "$DETECTED_OS" == "macos" ]]; then
    dim  "  make reload   # from the Dark Flow repo — (re)loads the worker under launchd (auto-restart)"
    dim  "  # then run the webapp interactively (needed for the cmux buttons):  make web"
    dim  "  # or just the worker:  launchctl bootstrap gui/\$(id -u) $HOME/Library/LaunchAgents/com.darkflow.worker.plist"
    dim  "  # or a bare background process:"
  fi
  dim  "  nohup ${BASH_BIN} ${GLOBAL_DIR}/darkflow-run.sh >/dev/null 2>> ${GLOBAL_DIR}/worker.err.log &"
  if [[ "$DETECTED_OS" == "macos" ]]; then
    dim  "Stop it with:  launchctl bootout gui/\$(id -u)/com.darkflow.worker   (bare process: pkill -f ${GLOBAL_DIR}/darkflow-run.sh)"
  else
    dim  "Stop it with:  pkill -f ${GLOBAL_DIR}/darkflow-run.sh"
  fi
}

# Remove the now-obsolete per-project worker + command copies. Only runs inside a
# project (skipped during --self-update, which has no project context).
cleanup_legacy_project_files() {
  [[ "$DRY_RUN" == true || "$SELF_UPDATE" == true ]] && return
  if [[ -f ".darkflow.d/darkflow-run.sh" ]]; then
    rm -f ".darkflow.d/darkflow-run.sh"
    success "Removed legacy per-project worker (.darkflow.d/darkflow-run.sh) — now global"
  fi
  if [[ -d ".claude/commands/darkflow" ]]; then
    rm -rf ".claude/commands/darkflow"
    success "Removed per-project commands (.claude/commands/darkflow/) — now in ~/.claude/commands/darkflow/"
  fi
  [[ -f ".claude/commands/darkflow.md" ]] && rm -f ".claude/commands/darkflow.md"

  # Config + schedule + helpers are centralized now (DB + ~/.darkflow/). Drop the
  # stale per-project cache/operational files so nothing reads a stale copy.
  # .darkflow.d/ itself stays — it's the runtime dir (state, metrics, logs).
  local _removed=false f
  for f in ".darkflow" ".darkflow.d/routines.yml" ".darkflow.d/routines.yml.bak-stagger" \
           ".darkflow.d/get-config.sh" ".darkflow.d/darkflow-run.sh"; do
    [[ -e "$f" ]] && { rm -f "$f"; _removed=true; }
  done
  [[ -d ".darkflow.d/mailbox" ]] && { rm -rf ".darkflow.d/mailbox"; _removed=true; }
  [[ "$_removed" == true ]] && success "Removed legacy per-project config/helpers (.darkflow, routines.yml, get-config.sh, per-project darkflow-run.sh, mailbox) — now centralized"

  # Orphaned doc from the pre-v4.0.0 GitHub-Issues era. The template no longer
  # ships it, so smart_update never touches it — drop it so no session reads a
  # stale label-based task loop.
  if [[ -f "docs/github-issues.md" ]]; then
    rm -f "docs/github-issues.md"
    success "Removed obsolete docs/github-issues.md — tasks live in Dark Flow's own store now"
  fi
  return 0
}

global_bootstrap() {
  header "Global worker (one worker for all projects)"
  install_global_worker
  install_user_commands
  install_global_helpers
  write_global_config
  worker_start_help
  cleanup_legacy_project_files
}

# Register / refresh this project in the Web UI (the DB is the source of truth for
# settings). On first contact /api/ingest creates the row from these values; on
# later runs it deliberately leaves settings alone (they're edited in the UI).
# Identity is the GitHub repo URL, so a remote must exist.
register_project() {
  local modules_csv="$1"
  [[ "$DRY_RUN" == true ]] && { info "Would register project in the Web UI"; return; }
  command -v curl &>/dev/null && command -v jq &>/dev/null && command -v gh &>/dev/null || {
    warn "curl, jq and gh are required to register the project in the Web UI — skipping."; return; }
  local repo_url; repo_url=$(gh repo view --json url -q .url 2>/dev/null || true)
  if [[ -z "$repo_url" ]]; then
    warn "No GitHub remote yet — add one and re-run install, or add the project in the Web UI, to register it."
    return
  fi
  local wu; wu=$(read_config webapp_url "$WEBAPP_URL")
  [[ -n "$wu" ]] || { warn "No webapp_url configured — cannot register the project."; return; }
  local modules_json; modules_json=$(jq -nc --arg csv "$modules_csv" '$csv | split(",") | map(select(length>0))')
  local payload
  payload=$(jq -nc \
    --arg repoUrl "$repo_url" \
    --arg name "$PROJECT_NAME" \
    --arg localPath "$(pwd)" \
    --arg branch "$MAIN_BRANCH" \
    --arg language "$LANGUAGE" \
    --arg mergeStrategy "$MERGE_STRATEGY" \
    --arg version "$LATEST_VERSION" \
    --arg obsTool "${OBS_TOOL:-}" \
    --arg obsUrl "${OBS_URL:-}" \
    --argjson modules "$modules_json" \
    '{repoUrl:$repoUrl, name:$name, localPath:$localPath, branch:$branch, language:$language,
      mergeStrategy:$mergeStrategy, modules:$modules, darkflowVersion:$version}
     + (if $obsTool != "" then {obsTool:$obsTool} else {} end)
     + (if $obsUrl  != "" then {obsUrl:$obsUrl}  else {} end)')
  if curl -fsS -m 10 -X POST "${wu}/api/ingest" -H 'Content-Type: application/json' -d "$payload" >/dev/null 2>&1; then
    success "Registered project in the Web UI (${wu})"
  else
    warn "Could not reach the Web UI at ${wu} — start it and re-run install, or add the project in the UI."
  fi
}

# ── Global-only self-update (manual: `install.sh --self-update`) ──────────────
# Refreshes just the global worker + user-scope commands, then exits — no project
# scaffolding, labels, or sync. cwd is irrelevant here.
if [[ "$SELF_UPDATE" == true ]]; then
  LATEST_VERSION=$(fetch_raw "VERSION" | tr -d '[:space:]')
  [[ -z "$LATEST_VERSION" ]] && LATEST_VERSION="0.0.0"
  global_bootstrap
  echo ""
  success "Dark Flow global worker refreshed to v${LATEST_VERSION}"
  exit 0
fi

# ── Mode detection ────────────────────────────────────────────────────────────

MODE=fresh
INSTALLED_VERSION=""
LATEST_VERSION=$(fetch_raw "VERSION" | tr -d '[:space:]')
[[ -z "$LATEST_VERSION" ]] && LATEST_VERSION="0.0.0"

# A project is "installed" when it's already registered in the Web UI, or it still
# carries the scaffolding marker from a previous install. There is no per-project
# version anymore (it's machine-global), so re-applying templates is idempotent —
# we always run a full update rather than a version-compare quick-exit.
if project_registered || [[ -f ".darkflow.d/claude.md" ]]; then
  MODE=update
fi

# ── Read existing config (update mode only) ───────────────────────────────────

MODULES=""
if [[ "$MODE" == "update" ]]; then
  [[ -z "$LANGUAGE"       ]] && LANGUAGE=$(read_config language "")
  [[ -z "$MAIN_BRANCH"    ]] && MAIN_BRANCH=$(read_config branch "")
  [[ -z "$MERGE_STRATEGY" ]] && MERGE_STRATEGY=$(read_config merge_strategy "")
  MODULES=$(read_config modules "")
  [[ -z "$OBS_TOOL"           ]] && OBS_TOOL=$(read_config obs_tool "")
  [[ -z "$OBS_URL"            ]] && OBS_URL=$(read_config obs_url "")
  [[ -z "$PROJECT_NAME" ]] && PROJECT_NAME=$(read_config name "")
  WEBAPP_URL=$(read_config webapp_url "$WEBAPP_URL")
  # Populate MOD_* from .darkflow (command-line flags take precedence)
  [[ "$MODULES" == *"analytics"*     && -z "$MOD_ANALYTICS"     ]] && MOD_ANALYTICS=true
  [[ "$MODULES" == *"observability"* && -z "$MOD_OBSERVABILITY" ]] && MOD_OBSERVABILITY=true
  [[ "$MODULES" == *"gsc"*           && -z "$MOD_GSC"           ]] && MOD_GSC=true
  [[ "$MODULES" == *"ads"*           && -z "$MOD_ADS"           ]] && MOD_ADS=true
  [[ "$MODULES" == *"coolify"*       && -z "$MOD_COOLIFY"       ]] && MOD_COOLIFY=true
  [[ "$MODULES" == *"arch-review"*   && -z "$MOD_ARCH_REVIEW"   ]] && MOD_ARCH_REVIEW=true
  [[ "$MODULES" == *"mailbox"*       && -z "$MOD_MAILBOX"       ]] && MOD_MAILBOX=true
  [[ "$MODULES" == *"docs-audit"*       && -z "$MOD_DOCS_AUDIT"      ]] && MOD_DOCS_AUDIT=true
  [[ "$MODULES" == *"impeccable"*       && -z "$MOD_IMPECCABLE"       ]] && MOD_IMPECCABLE=true
  [[ "$MODULES" == *"ci-gate"*          && -z "$MOD_CI_GATE"          ]] && MOD_CI_GATE=true
  # retired module names still sitting in an old config.json: fallow folded into
  # arch-review (C2); claude-update / product-overview simply disappear
  [[ "$MODULES" == *"fallow"*           && -z "$MOD_ARCH_REVIEW"      ]] && MOD_ARCH_REVIEW=true
fi

# ── Mode header ───────────────────────────────────────────────────────────────

if [[ "$MODE" == "fresh" ]]; then
  echo ""
  [[ "$USE_LOCAL" == true ]] && info "Using local templates from $SCRIPT_DIR" || info "Fetching templates from GitHub..."
else
  header "Dark Flow update"
  echo -e "  Installed: ${BOLD}${INSTALLED_VERSION}${RESET}"
  echo -e "  Latest:    ${BOLD}${LATEST_VERSION}${RESET}"
  echo -e "  Project:   ${TARGET_DIR}"
  [[ "$DRY_RUN" == true ]] && echo -e "\n${YELLOW}DRY RUN — no changes will be applied${RESET}"
  echo ""
  # Show changelog entries since installed version
  CHANGELOG=$(fetch_raw "CHANGELOG.md")
  if [[ -n "$CHANGELOG" ]]; then
    echo -e "${BOLD}Changes since ${INSTALLED_VERSION}:${RESET}"
    awk "/## \[${LATEST_VERSION}\]/,/## \[${INSTALLED_VERSION}\]/" <<< "$CHANGELOG" \
      | grep -v "## \[${INSTALLED_VERSION}\]" \
      | head -40 \
      || true
    echo ""
  fi
fi

# ── Project name ──────────────────────────────────────────────────────────────

if [[ -z "$PROJECT_NAME" ]]; then
  if [[ -f "package.json" ]]; then
    # A package.json with no "name" field makes `node -p` print the literal
    # string "undefined" and exit 0, so the -n guard below passes and the
    # fallback to the directory name never runs — the project registers as
    # "undefined". Coerce to an empty string in JS, and reject the literals
    # defensively for older node builds.
    inferred=$(node -p "require('./package.json').name || ''" 2>/dev/null || true)
    [[ "$inferred" == "undefined" || "$inferred" == "null" ]] && inferred=""
    [[ -n "$inferred" ]] && PROJECT_NAME="$inferred"
  fi
  [[ -z "$PROJECT_NAME" ]] && PROJECT_NAME="$(basename "$TARGET_DIR")"

  if [[ "$NON_INTERACTIVE" == false && -t 0 ]]; then
    read -rp "Project name [${PROJECT_NAME}]: " _input
    [[ -n "$_input" ]] && PROJECT_NAME="$_input"
  fi
fi

[[ "$MODE" == "fresh" ]] && header "Installing Dark Flow for \"${PROJECT_NAME}\""

# ── Language ──────────────────────────────────────────────────────────────────

if [[ -z "$LANGUAGE" ]]; then
  if [[ "$NON_INTERACTIVE" == true || ! -t 0 ]]; then
    LANGUAGE="English"
  else
    echo ""
    echo -e "${BOLD}Communication language${RESET} — for tasks, comments, commits, and chat. The product itself always stays in English."
    echo ""
    echo "  1) English (default)"
    echo "  2) Russian"
    echo "  3) Spanish"
    echo "  4) German"
    echo "  5) Other"
    echo ""
    read -rp "  Choice [1]: " _lang_choice
    case "${_lang_choice:-1}" in
      1|"")    LANGUAGE="English" ;;
      2)       LANGUAGE="Russian" ;;
      3)       LANGUAGE="Spanish" ;;
      4)       LANGUAGE="German" ;;
      5)       read -rp "  Language name: " LANGUAGE
               [[ -z "$LANGUAGE" ]] && LANGUAGE="English" ;;
      *)       LANGUAGE="${_lang_choice}" ;;
    esac
    echo ""
  fi
fi

info "Language: ${LANGUAGE}"

# ── Branch & merge strategy ───────────────────────────────────────────────────

if [[ -z "$MAIN_BRANCH" ]]; then
  # Note: on an unborn HEAD (fresh repo, zero commits) some git versions write
  # "HEAD" to stdout AND exit non-zero, so `cmd 2>/dev/null || echo fallback`
  # would concatenate both into one two-line string. Capture then validate.
  _git_branch=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || true)
  [[ -z "$_git_branch" || "$_git_branch" == "HEAD" || "$_git_branch" == *$'\n'* ]] && _git_branch="main"
  if [[ "$NON_INTERACTIVE" == true || ! -t 0 ]]; then
    MAIN_BRANCH="$_git_branch"
  else
    echo ""
    read -rp "Main branch name [${_git_branch}]: " _branch_input
    MAIN_BRANCH="${_branch_input:-$_git_branch}"
  fi
fi

if [[ -z "$MERGE_STRATEGY" ]]; then
  if [[ "$NON_INTERACTIVE" == true || ! -t 0 ]]; then
    MERGE_STRATEGY="direct"
  else
    echo ""
    echo -e "${BOLD}Fix Issues merge strategy${RESET}"
    echo ""
    echo "  1) Direct commit — agent commits and pushes directly to ${MAIN_BRANCH} (default, faster)"
    echo "  2) Pull request — agent opens a PR, an independent reviewer checks it, the worker merges (safer, auditable)"
    echo ""
    read -rp "  Choice [1]: " _merge_choice
    case "${_merge_choice:-1}" in
      2) MERGE_STRATEGY="pr" ;;
      *) MERGE_STRATEGY="direct" ;;
    esac
    echo ""
  fi
fi

info "Branch: ${MAIN_BRANCH} | Merge: ${MERGE_STRATEGY}"

# ── Module selection ──────────────────────────────────────────────────────────

ask_module() {
  local var="$1" label="$2" hint="$3" default="${4:-true}"
  # Skip if already set via flag or read from .darkflow
  [[ -n "${!var}" ]] && return
  if [[ "$NON_INTERACTIVE" == true || ! -t 0 ]]; then
    eval "$var=false"
    return
  fi
  local default_label
  [[ "$default" == true ]] && default_label="Y/n" || default_label="y/N"
  echo -e "  ${BOLD}${label}${RESET} ${DIM}${hint}${RESET}"
  read -rp "  Include? [${default_label}]: " _yn
  case "${_yn:-$default}" in
    [Yy1tT]*|true) eval "$var=true" ;;
    *)              eval "$var=false" ;;
  esac
  echo ""
}

if [[ "$NON_INTERACTIVE" == false && -t 0 ]] && \
   [[ -z "$MOD_ANALYTICS$MOD_OBSERVABILITY$MOD_GSC$MOD_ADS$MOD_COOLIFY$MOD_ARCH_REVIEW" ]]; then
  echo ""
  echo -e "${BOLD}Optional modules${RESET}${DIM} — select what applies to your project:${RESET}"
  echo ""
fi

ask_module MOD_ANALYTICS     "Analytics"           "(OpenPanel) — daily review routine → ## Analytics in the daily log"
ask_module MOD_OBSERVABILITY  "Observability"       "(SigNoz, Datadog, Grafana…) — daily error/latency monitoring routine"
ask_module MOD_GSC            "SEO"                 "weekly technical/on-page SEO audit + Google Search Console data → ## SEO in the daily log"
ask_module MOD_ADS            "Paid Ads"            "(Google Ads, Meta…) — weekly review → ## Ads in the daily log"              false
ask_module MOD_COOLIFY        "Coolify"             "deployment status check — one daily routine"
ask_module MOD_ARCH_REVIEW    "Architecture review" "weekly architecture + code-health audit (improve-codebase-architecture + fallow skills)" false
ask_module MOD_DOCS_AUDIT     "Docs audit"          "weekly docs <-> code drift check -> tasks" false
ask_module MOD_IMPECCABLE     "Design quality"      "weekly visual design audit + UX flow walk (impeccable skill)" false
ask_module MOD_MAILBOX        "Mailbox"             "(IMAP+SMTP) — hourly inbox check → tasks + automated replies" false

# ── Observability integration ─────────────────────────────────────────────────

if [[ "$MOD_OBSERVABILITY" == true && -z "$OBS_URL" && \
      "$NON_INTERACTIVE" == false && -t 0 ]]; then
  echo ""
  echo -e "${BOLD}Observability integration${RESET}"
  echo ""
  read -rp "  Connect your observability tool now? [Y/n]: " _want_obs
  case "${_want_obs:-Y}" in
    [Yy]*|"")
      echo ""
      echo "  1) SigNoz  2) Datadog  3) Grafana  4) Other"
      read -rp "  Choice [1]: " _obs_choice
      case "${_obs_choice:-1}" in
        1|"") OBS_TOOL="SigNoz" ;;
        2)    OBS_TOOL="Datadog" ;;
        3)    OBS_TOOL="Grafana" ;;
        4)    read -rp "  Tool name: " OBS_TOOL; [[ -z "$OBS_TOOL" ]] && OBS_TOOL="Observability" ;;
        *)    OBS_TOOL="$_obs_choice" ;;
      esac
      echo ""
      read -rp "  ${OBS_TOOL} URL: " OBS_URL
      read -rsp "  ${OBS_TOOL} API key: " OBS_API_KEY; echo ""
      echo ""
      ;;
    *) info "Skipping observability integration setup" ;;
  esac
fi

# ── OpenPanel integration ─────────────────────────────────────────────────────

# analytics-review reads OpenPanel through ~/.darkflow/openpanel, which takes its
# credentials from this project's .env (or .claude/settings.local.json → env). The MCP
# server is dead — openpanel-mcp-server never answers `initialize` — so there is nothing
# to register with `claude mcp add`. Skip the prompt when a read client is already there.
if [[ "$MOD_ANALYTICS" == true && "$NON_INTERACTIVE" == false && -t 0 ]] \
   && ! grep -qE '^OPENPANEL_(READ_)?CLIENT_ID=' .env 2>/dev/null \
   && ! grep -q 'OPENPANEL_READ_CLIENT_ID' .claude/settings.local.json 2>/dev/null; then
  echo ""
  echo -e "${BOLD}OpenPanel integration${RESET}"
  echo ""
  echo "  analytics-review reads OpenPanel via ~/.darkflow/openpanel (read-only)."
  echo "  Create a read client in OpenPanel (Settings → API Clients), then paste it here."
  echo "  Leave the client id empty to skip — the routine will report it as unconfigured."
  echo ""
  read -rp "  Read client id: " OP_CLIENT_ID
  if [[ -n "$OP_CLIENT_ID" ]]; then
    read -rsp "  Read client secret: " OP_CLIENT_SECRET; echo ""
    read -rp "  API URL [https://openpanel.chatindex.app/api]: " OP_API_URL
    [[ -z "$OP_API_URL" ]] && OP_API_URL="https://openpanel.chatindex.app/api"
    # The CLI falls back to the git-root directory name, but an explicit id is the
    # difference between a real zero and "that project does not exist".
    read -rp "  OpenPanel project id [$(basename "$PWD")]: " OP_PROJECT_ID
    [[ -z "$OP_PROJECT_ID" ]] && OP_PROJECT_ID="$(basename "$PWD")"
  fi
  echo ""
fi

# ── Mailbox integration ───────────────────────────────────────────────────────

if [[ "$MOD_MAILBOX" == true && -z "$MAILBOX_IMAP_HOST" && \
      "$NON_INTERACTIVE" == false && -t 0 ]]; then
  echo ""
  echo -e "${BOLD}Mailbox integration${RESET}"
  echo ""
  read -rp "  Configure IMAP/SMTP now? [Y/n]: " _want_mailbox
  case "${_want_mailbox:-Y}" in
    [Yy]*|"")
      echo ""
      echo -e "  ${DIM}IMAP (incoming mail)${RESET}"
      read -rp "  IMAP host: " MAILBOX_IMAP_HOST
      read -rp "  IMAP port [993]: " MAILBOX_IMAP_PORT
      [[ -z "$MAILBOX_IMAP_PORT" ]] && MAILBOX_IMAP_PORT="993"
      read -rp "  IMAP username: " MAILBOX_IMAP_USER
      read -rsp "  IMAP password: " MAILBOX_IMAP_PASSWORD; echo ""
      echo ""
      echo -e "  ${DIM}SMTP (outgoing mail — for sending replies)${RESET}"
      read -rp "  SMTP host [${MAILBOX_IMAP_HOST}]: " MAILBOX_SMTP_HOST
      [[ -z "$MAILBOX_SMTP_HOST" ]] && MAILBOX_SMTP_HOST="$MAILBOX_IMAP_HOST"
      read -rp "  SMTP port [587]: " MAILBOX_SMTP_PORT
      [[ -z "$MAILBOX_SMTP_PORT" ]] && MAILBOX_SMTP_PORT="587"
      read -rp "  SMTP username [${MAILBOX_IMAP_USER}]: " MAILBOX_SMTP_USER
      [[ -z "$MAILBOX_SMTP_USER" ]] && MAILBOX_SMTP_USER="$MAILBOX_IMAP_USER"
      read -rsp "  SMTP password (leave blank to reuse IMAP password): " MAILBOX_SMTP_PASSWORD; echo ""
      [[ -z "$MAILBOX_SMTP_PASSWORD" ]] && MAILBOX_SMTP_PASSWORD="$MAILBOX_IMAP_PASSWORD"
      echo ""
      ;;
    *) info "Skipping mailbox integration setup" ;;
  esac
fi

# ── Derived vars ──────────────────────────────────────────────────────────────

SLUG=$(project_slug)
if [[ "$MODE" == "update" ]]; then
  _existing_slug=$(read_config slug "")
  [[ -n "$_existing_slug" ]] && SLUG="$_existing_slug"
fi

# ── File / template helpers ───────────────────────────────────────────────────

fetch_file() {
  local rel_path="$1" dest="$2"
  mkdir -p "$(dirname "$dest")"
  if [[ "$USE_LOCAL" == true ]]; then
    cp "$SOURCE_DIR/$rel_path" "$dest"
  else
    curl -fsSL "${DARKFLOW_REPO}/templates/${rel_path}?t=$(date +%s)" -o "$dest"
  fi
}

# Add if missing. If exists: skip when identical, warn+diff if locally modified,
# overwrite silently with --force.
smart_update_template() {
  local rel_path="$1" dest="$2" is_exec="${3:-}" always_update="${4:-}"

  if [[ ! -f "$dest" ]]; then
    if [[ "$DRY_RUN" == false ]]; then
      fetch_file "$rel_path" "$dest"
      [[ "$is_exec" == "true" ]] && chmod +x "$dest"
      success "Added: $dest"
    else
      info "Would add: $dest"
    fi
    return
  fi

  local latest current
  if [[ "$USE_LOCAL" == true ]]; then
    latest=$(cat "$SOURCE_DIR/$rel_path" 2>/dev/null || echo "")
  else
    latest=$(curl -fsSL "${DARKFLOW_REPO}/templates/${rel_path}?t=$(date +%s)" 2>/dev/null || echo "")
  fi
  if [[ -z "$latest" ]]; then
    warn "Skipped update for $dest (could not fetch upstream — network error or file missing)"
    return
  fi
  current=$(cat "$dest")

  if [[ "$current" == "$latest" ]]; then
    skip "$dest (unchanged)"
  elif [[ "$FORCE" == true || "$always_update" == "true" ]]; then
    if [[ "$DRY_RUN" == false ]]; then
      echo "$latest" > "$dest"
      [[ "$is_exec" == "true" ]] && chmod +x "$dest"
      if [[ "$always_update" == "true" ]]; then
        changed "Updated (infrastructure): $dest"
      else
        changed "Updated (--force): $dest"
      fi
    else
      info "Would update: $dest"
    fi
  else
    warn "Locally modified: $dest"
    dim "New upstream version available. Use --force to overwrite."
    diff <(echo "$current") <(echo "$latest") | head -20 | sed 's/^/  /' || true
  fi
}

make_dir() {
  local d="$1"
  if [[ ! -d "$d" ]]; then
    if [[ "$DRY_RUN" == false ]]; then
      mkdir -p "$d"
      touch "$d/.gitkeep"
      success "mkdir $d"
    else
      info "Would create: $d/"
    fi
  fi
}

inject_name() {
  local file="$1"
  if [[ "$(uname)" == "Darwin" ]]; then
    sed -i '' "s|{{PROJECT_NAME}}|${PROJECT_NAME}|g" "$file"
  else
    sed -i "s|{{PROJECT_NAME}}|${PROJECT_NAME}|g" "$file"
  fi
}

inject_makefile_block() {
  local block_file="$1" target="Makefile"
  if [[ "$DRY_RUN" == true ]]; then
    if [[ ! -f "$target" ]]; then
      info "Would create Makefile with Dark Flow targets"
    elif grep -q "# darkflow:start" "$target"; then
      info "Would update Dark Flow block in Makefile"
    else
      info "Would append Dark Flow block to existing Makefile"
    fi
    return
  fi
  if [[ ! -f "$target" ]]; then
    cp "$block_file" "$target"
    success "Created Makefile with Dark Flow targets (run: make df-help)"
  elif grep -q "# darkflow:start" "$target"; then
    awk -v bf="$block_file" '
      /# darkflow:start/ { while ((getline l < bf) > 0) print l; close(bf); skip=1; next }
      skip && /# darkflow:end/ { skip=0; next }
      skip { next }
      { print }
    ' "$target" > "$target.tmp" && mv "$target.tmp" "$target"
    success "Updated Dark Flow block in Makefile"
  else
    printf '\n' >> "$target"
    cat "$block_file" >> "$target"
    success "Appended Dark Flow block to existing Makefile"
  fi
}

sync_makefile() {
  local _mkfile_tmp
  _mkfile_tmp=$(mktemp)
  if [[ "$USE_LOCAL" == true ]]; then
    cp "$SOURCE_DIR/Makefile.darkflow" "$_mkfile_tmp" 2>/dev/null || true
  else
    curl -fsSL "${DARKFLOW_REPO}/templates/Makefile.darkflow?t=$(date +%s)" \
      -o "$_mkfile_tmp" 2>/dev/null || true
  fi
  [[ -s "$_mkfile_tmp" ]] && inject_makefile_block "$_mkfile_tmp"
  rm -f "$_mkfile_tmp"
}

# ── CLAUDE.md ─────────────────────────────────────────────────────────────────

# Generates the standalone Dark Flow instructions file (.darkflow.d/claude.md).
# CLAUDE.md itself is never rewritten — only a single @-include line is added to it.
# No @-imports in here: Claude Code resolves them relative to THIS file, so `@docs/…`
# pointed at `.darkflow.d/docs/…` and was silently dropped in every project. The docs
# stay on-demand reads (always-loading them would cost ~4k tokens per session).
generate_darkflow_md() {
  cat << 'HEREDOC'
## Documentation & Agent Workflow

Workflow docs — read when a task needs the detail: `docs/agent-workflow.md`, `docs/tasks.md`,
`docs/auto-approve.md`.

### Project constraints

Before proposing or making **any** change — especially in analysis/optimization routines that
file tasks — honor every constraint in `.darkflow.d/constraints.md`. If a finding would violate
a constraint, drop it: do not file the task and do not make the change.

### Project overrides

`.darkflow.d/overrides.md` holds this project's deviations from the Dark Flow rules — accepted
`retro` proposals that apply here only. Updates never overwrite it. Where it contradicts a
routine's command or `docs/agent-workflow.md`, the override wins. Tuning values (windows, minimum
data, thresholds) live in `docs/state/tuning.md` and win over the defaults the same way.

HEREDOC

  echo "**Communication language:** ${LANGUAGE} — use it ONLY for human-facing text you write *about* the work: tasks, comments, commit messages, PR descriptions, and console/chat output."
  echo "**Product language:** English — everything shipped *inside* the product is always written in English, regardless of the communication language: source code, identifiers, code comments, UI copy, user-facing strings, logs, and in-product docs. Setting the communication language to anything other than English never changes this."
  echo "**Main branch:** \`${MAIN_BRANCH}\`"
  if [[ "$MERGE_STRATEGY" == "direct" ]]; then
    echo "**Fix Issues strategy:** commit and push directly to \`${MAIN_BRANCH}\` — no pull requests."
  else
    echo "**Fix Issues strategy:** open a pull request against \`${MAIN_BRANCH}\` referencing \"Task #N\" and **do not merge it**: stop at \"PR open, CI green\", set the task to \`in-review\`. \`/darkflow:verify-task\` reviews it against the acceptance criteria and the worker merges on pass."
  fi
  echo "**Workspace rule:** never create a git worktree (\`git worktree add\`) — always work in the project root on \`${MAIN_BRANCH}\`. If the PR strategy needs a feature branch, create it in place with \`git checkout -b\` based off \`${MAIN_BRANCH}\`."
  echo ""

  cat << 'HEREDOC'
### Project config

Every routine command starts by loading this — the contract is here, once, instead of
being copy-pasted into each command:

```bash
bash ~/.darkflow/get-config.sh          # pulls the latest settings from the Web UI
cat .darkflow.d/state/config.json       # and caches them here
```

`get-config.sh` falls back to the cached file silently when the server is unreachable.
If the file is missing entirely, carry on with the defaults below — never stop for it.

| Key | Meaning | Default |
|---|---|---|
| `language` | language for tasks, comments and console output | English |
| `branch` | base branch | `main` |
| `mergeStrategy` | `pr` or `direct` — how a fix lands | `direct` |
| `domain` | public production URL | none — auto-discover or skip live checks |
| `stagingUrl` | pre-production URL, when the project has one | none |
| `coolify_app` | Coolify app UUID | none — resolve it at run time |

A command names only the keys it actually uses; everything else about this step is here.

### How to write

Terse. Bullets, numbers and tables carry more than paragraphs do, and a routine's output
is read at a glance, not studied.

- No preamble, no restating the task, no summary of what you are about to do.
- Task comments: 1–3 sentences. What changed, and where.
- **Never write "looks fine overall", "no major issues", or an empty section to prove you
  ran.** A clean run says nothing at all — silence *is* the clean result.
- Findings get a number, a file and a line. "Some components could be improved" is not a finding.

### The daily log

One document per day: `docs/logs/YYYY-MM-DD.md`. Every routine appends its own section to
today's file — `## Security`, `## Analytics`, `## Performance`, `## Changes`, `## UX`, one per
source. Create the file if it is not there yet; **never rewrite a section someone else wrote**,
and never rewrite yesterday's file.

One file a day beats one file per routine per day: the whole day is read at once, and a routine
that found nothing leaves no trace at all instead of a file saying "nothing found".

**A clean run appends nothing.** No section, no heading, no "no issues this run". That silence
is what makes the threshold below work.

Logs are never rotated. A file a day is small, and moving old ones away would break the streak
count — the history the threshold reads is exactly the history that would have been archived.

### Observation → task

Two different things arrive at this decision, and they are not treated the same.

**An incident** — something is broken *right now*: the site is down, a deploy failed, an error is
firing in production, a dependency has a known exploit. File it on **first sight**, `--status
approved`, so `fix-issues` takes it on the next tick. No threshold, no waiting.

**An observation** — something that might be worth improving: a metric drifting, a page getting
slower, a pattern that looks wrong. File it only once it has shown up in **3 consecutive runs**,
or in **2 independent sources** on the same run. Anything less is noise; a one-off number is a
one-off number.

**Except the cheap and reversible** — a title, a text, a meta tag, a CTA label: one revert undoes
it and it costs no money. Act on it from the **first** observation as a hypothesis with a metric
and a due date (`docs/agent-workflow.md` → *Hypotheses: fields, measurement, verdict*); its
verdict filters out the noise. The 3-run threshold is for changes that are expensive to make or
to undo.

Counting is over *runs*, not over log files. A clean run writes no section, so:

```bash
~/.darkflow/df runs <routine> --limit 5   # how many times this routine actually ran, and when
rg -l '^## <Section>' docs/logs/          # which days carried the observation
```

A run that left no section **breaks the streak** — it is evidence the thing was not there, not a
gap in the record.

**Status: `approved` by default, `proposed` only for the gates.** An incident or a defect (the
product misbehaves, the fix is reversible, outside `.darkflow.d/forbidden-paths`) is filed
`approved`; an improvement with an uncertain effect becomes a hypothesis; only money, words on the
owner's behalf, data loss, legal, the system's rules and direction wait in the triage queue as
`proposed` (`docs/auto-approve.md` → *How to pick the status*). Never `needs-human` for a finding:
in Dark Flow `needs-human` means "the agent is stuck: no access, no config, the checks failed".

HEREDOC

  cat << 'HEREDOC'
### What a routine commits

An audit writes into the repo — its daily-log section, sometimes a `docs/state/` file. Left
uncommitted those pile up and leak into whatever branch the next `fix-issues` run opens.

Two preconditions hold in **every** mode, and they are not negotiable:

1. **`HEAD` is on the base branch.** If it is not, the previous run left the checkout dirty:
   write nothing, commit nothing, say so, and stop. Committing onto someone else's feature
   branch is worse than doing nothing.
2. **A routine stages only its own paths.** Explicitly listed, one by one. `git add -A` is never
   correct here — it sweeps up whatever else happens to be in the working copy.

HEREDOC

  if [[ "$MERGE_STRATEGY" == "direct" ]]; then
    cat << HEREDOC
This project is on the **direct** strategy, so a routine finishes the job itself:

\`\`\`bash
git rev-parse --abbrev-ref HEAD                  # must print ${MAIN_BRANCH}
git add docs/logs/\$(date +%F).md                 # …and any other path THIS routine wrote
git commit -m "docs: <routine> — <one line>"
git push origin ${MAIN_BRANCH}
\`\`\`
HEREDOC
  else
    cat << HEREDOC
This project is on the **pr** strategy, so a routine **commits nothing and pushes nothing**. It
leaves the file in the working copy; the next pull request carries it along. Pushing straight to
\`${MAIN_BRANCH}\` would bypass the review the strategy exists for.

\`fix-issues\` is what closes that loop: alongside the files of the task it is fixing, it also
stages \`docs/logs/\` and \`docs/state/\` when they changed. Still an explicit list — just a longer one.

An audit's own daily-log section therefore sits uncommitted until the next PR. That is expected,
and \`housekeeping\` knows it: its "uncommitted changes" check ignores those two paths.
HEREDOC
  fi

  cat << 'HEREDOC'

### Before each session

Check approved task queue:
```bash
~/.darkflow/df task list --status approved --state open
```
If there are approved tasks matching the current context — pick them first.
Before starting: set status to `in-progress`, leave a comment with the branch name.

### After each push

Confirm CI is green in the same session — don't push and walk away:
```bash
~/.darkflow/ci-wait.sh; echo "ci-wait exit: $?"
```
`0` = green (or no CI) · `2` = no run for this commit · `1` = **red — fix it or hand it to a human before finishing**.

### When to read docs

HEREDOC

  echo "- **Any UI/UX task** → \`docs/state/spec/screens.md\` + \`docs/state/spec/flows/\`"
  echo "- **Changing a user flow** → \`docs/state/spec/flows/\`"
  echo "- **Product / marketing decisions** → \`docs/state/product/positioning.md\` + \`docs/state/product/product.md\` + \`docs/state/product/pricing.md\`"
  [[ "$MOD_ANALYTICS" == true ]] && echo "- **Working with analytics events** → \`docs/state/product/metrics.md\` (not guessing event names). Read the data with \`~/.darkflow/openpanel\` (skill \`openpanel\`) from the project root — there is no OpenPanel MCP server, it never answers the handshake"
  echo "- **Context on what's working / broken right now** → the last 2–3 files in \`docs/logs/\`"
  echo "- **Before architectural changes** → \`docs/state/arch.md\` — the current map and its \`## Decisions\` table"

  echo ""
  echo "### When to write docs"
  echo ""
  echo "- **Changed a user flow** → update \`docs/state/spec/flows/*.md\`"
  echo "- **Added / removed a screen** → update \`docs/state/spec/screens.md\`"
  echo "- **Changed data model** → update \`docs/state/spec/data-model.md\`"
  echo "- **Changed system shape** (new service, integration, stack swap) → update \`docs/state/arch.md\`"
  echo "- **Changed pricing / billing** → update \`docs/state/product/pricing.md\`"
  echo "- **Made an architectural decision** → add a line to \`## Decisions\` in \`docs/state/arch.md\` (date · decision · why · where it shows)"
  echo "- **Anything a data run observed** → your section of today's \`docs/logs/YYYY-MM-DD.md\` — one file a day, one section per source; a clean run writes nothing"

  echo ""
  echo "### Active Routines"
  echo ""
  echo "Scheduled Claude Code agents that run this workflow automatically:"
  echo ""
  if [[ "$MERGE_STRATEGY" == "direct" ]]; then
    echo "- **Fix issues** (Hourly) — picks up an approved task → commit + push to ${MAIN_BRANCH}"
  else
    echo "- **Fix issues** (Hourly) — picks up an approved task → PR → merge to ${MAIN_BRANCH}"
  fi
  [[ "$MOD_ANALYTICS"     == true ]] && echo "- **Analytics review** (Daily 8:00) — OpenPanel + recent commits → tasks"
  if [[ "$MOD_OBSERVABILITY" == true ]]; then
    local _obs_label="${OBS_TOOL:-Observability tool}"
    echo "- **Observability check** (Daily 8:30) — ${_obs_label}: errors / slow queries / latency → tasks"
  fi
  [[ "$MOD_GSC"           == true ]] && echo "- **SEO check** (Weekly Mon 8:00) — technical/on-page SEO audit + Google Search Console → tasks"
  [[ "$MOD_ADS"           == true ]] && echo "- **Ads review** (Weekly Mon 8:00) — paid ads performance → tasks"
  [[ "$MOD_COOLIFY"       == true ]] && echo "- **Coolify check deployment** (Daily 9:00) — deploy status → critical task on failure"
  [[ "$MOD_ARCH_REVIEW"   == true ]] && echo "- **Architecture review** (Weekly Sun 2:00) — module boundaries + fallow code health → tasks"
  [[ "$MOD_MAILBOX"       == true ]] && echo "- **Mailbox check** (Hourly) — IMAP inbox → tasks with reply/fix action choice; approved replies sent via SMTP"
  echo "- **Build optimization** (Weekly Sun 4:00) — build + deploy pipeline analysis → tasks"
  echo "- **Uptime check** (Every 4h) — DNS + HTTP + page-load check; site down → auto-approved critical task"
  [[ "$MOD_DOCS_AUDIT"    == true ]] && echo "- **Docs audit** (Weekly Sun 5:00) — docs ↔ code drift → tasks"
  [[ "$MOD_IMPECCABLE" == true ]] && echo "- **Check design** (Weekly Sat 10:00) — visual quality, UI performance, production readiness → tasks"
  [[ "$MOD_IMPECCABLE" == true ]] && echo "- **Check UX** (Weekly Sat 11:00) — key flows walked in a real browser, mobile + desktop → tasks"
  echo ""
  echo "Schedule: managed in the Web UI (Settings → Routine schedule)  |  Worker: one global \`~/.darkflow/darkflow-run.sh\` services every project"
  echo "Run any routine manually (from this project dir): \`~/.darkflow/darkflow-run.sh <name>\`"
  echo "List status (from this project dir): \`~/.darkflow/darkflow-run.sh --list\`"
  echo ""
  echo "### Dark Flow commands"
  echo ""
  echo "Use \`/darkflow\` inside Claude Code to check workflow health and review the approved queue."
  echo ""
  echo "Workflow commands: \`/darkflow:add-issue\`, \`/darkflow:update\`, \`/darkflow:install\`."
  echo ""
  echo "Manual commands (run by hand, never scheduled):"
  echo "- \`/darkflow:checklist-review [group]\` — score the product against the readiness checklists in \`~/.darkflow/checklists/\`; report only, files no tasks"
  echo "- \`/darkflow:submit-to-directories [n|name]\` — submit the product to the directories in \`~/.darkflow/directories.csv\` through a real browser; state in \`docs/state/directories.md\`, never pays"
  echo ""
  echo "Routine commands (run any routine interactively or use as the routine prompt):"
  echo "- \`/darkflow:fix-issues\` — pick up one approved task and close it"
  [[ "$MOD_ANALYTICS"     == true ]] && echo "- \`/darkflow:analytics-review\` — OpenPanel + commits → tasks"
  [[ "$MOD_OBSERVABILITY" == true ]] && echo "- \`/darkflow:observability-check\` — errors / slow queries / latency → tasks"
  [[ "$MOD_GSC"           == true ]] && echo "- \`/darkflow:seo-check\` — technical/on-page SEO audit + Google Search Console → tasks"
  [[ "$MOD_ADS"           == true ]] && echo "- \`/darkflow:ads-review\` — paid ads performance → tasks"
  [[ "$MOD_COOLIFY"       == true ]] && echo "- \`/darkflow:coolify-check-deployment\` — deployment status check"
  [[ "$MOD_DOCS_AUDIT"        == true ]] && echo "- \`/darkflow:docs-audit\` — docs <-> code drift check → tasks"
  [[ "$MOD_ARCH_REVIEW"   == true ]] && echo "- \`/darkflow:architecture-review\` — module boundaries + fallow code health → tasks"
  [[ "$MOD_MAILBOX"       == true ]] && echo "- \`/darkflow:mailbox-check\` — read new mail and send approved replies via SMTP"
  echo "- \`/darkflow:security-audit\` — GitHub alerts + code review + live check → tasks"
  echo "- \`/darkflow:build-optimization\` — build + deploy optimization analysis → tasks"
  echo "- \`/darkflow:uptime-check\` — DNS + HTTP + page-load check; site down → auto-approved critical task"
  [[ "$MOD_IMPECCABLE" == true ]] && echo "- \`/darkflow:check-design\` — visual quality, UI performance, production readiness → tasks"
  [[ "$MOD_IMPECCABLE" == true ]] && echo "- \`/darkflow:check-ux\` — key flows walked in a real browser, mobile + desktop → tasks"
  # The last line is a conditional: with every module off it returns 1, and under
  # `set -e` that kills the installer at step 4/4.
  return 0
}

# Writes .darkflow.d/claude.md with full Dark Flow instructions, then ensures
# CLAUDE.md has a single @-include line pointing to it. CLAUDE.md content is
# never rewritten — only the one reference line is appended if absent.
sync_claude_md() {
  if [[ "$SKIP_CLAUDE_SNIPPET" == true ]]; then
    info "Skipping Dark Flow docs (--no-claude)"
    return
  fi
  if [[ "$DRY_RUN" == true ]]; then
    info "Would write .darkflow.d/claude.md and add @-include to CLAUDE.md"
    return
  fi

  generate_darkflow_md > ".darkflow.d/claude.md"
  success "Updated .darkflow.d/claude.md"

  # Ensure the per-project constraints file exists — never clobber user content.
  if [[ ! -f ".darkflow.d/constraints.md" ]]; then
    printf '# Project constraints\n\n<!-- One constraint per line. Routines that propose changes will honor these. -->\n' > ".darkflow.d/constraints.md"
    success "Created .darkflow.d/constraints.md"
  fi

  # Forbidden zones for unattended merges (docs/auto-approve.md, rule 3). A generic seed —
  # the project's agent refines it to this codebase's real paths, the owner reviews it once.
  # Never clobbered: once it exists it is project content.
  if [[ ! -f ".darkflow.d/forbidden-paths" ]]; then
    cat > ".darkflow.d/forbidden-paths" << 'FORBIDDEN'
# Paths the worker never merges unattended — a PR touching one goes to needs-human.
# One bash pattern per line; `*` matches across `/`. See docs/auto-approve.md (rule 3).
# GENERIC SEED: replace with this project's real billing / auth / migration / legal paths.

# billing, payments, prices
*billing*
*payment*
*checkout*
*stripe*
*paddle*
*polar*
*pricing*
*subscription*
# authentication and access
*auth*
*session*
*middleware.*
*permission*
# data-changing migrations
*migrations/*
*migrate*
*.sql
# legal texts
*terms*
*privacy*
*legal*
# the rules of the system itself
.darkflow.d/*
.claude/*
CLAUDE.md
AGENTS.md
docs/auto-approve.md
.github/workflows/*
FORBIDDEN
    success "Created .darkflow.d/forbidden-paths (generic seed — refine to this project's paths)"
  fi

  # Project content of the autonomous loop: created once, never overwritten afterwards.
  if [[ ! -f ".darkflow.d/overrides.md" ]]; then
    printf '# Project overrides\n\n<!-- Accepted /darkflow:retro proposals that apply to this project only. Never overwritten by updates. -->\n' > ".darkflow.d/overrides.md"
    success "Created .darkflow.d/overrides.md"
  fi
  local _seed
  for _seed in docs/state/tuning.md docs/state/product/ideas.md; do
    if [[ ! -f "$_seed" ]]; then
      fetch_file "$_seed" "$_seed" && success "Created $_seed"
    fi
  done

  if [[ ! -f "CLAUDE.md" ]]; then
    { echo "# CLAUDE.md"; echo ""; echo "@.darkflow.d/claude.md"; } > CLAUDE.md
    success "Created CLAUDE.md with Dark Flow reference"
  elif ! grep -qF "@.darkflow.d/claude.md" CLAUDE.md; then
    echo "" >> CLAUDE.md
    echo "@.darkflow.d/claude.md" >> CLAUDE.md
    success "Added @.darkflow.d/claude.md reference to CLAUDE.md"
  else
    skip "CLAUDE.md already references .darkflow.d/claude.md"
  fi
}

# ── Checklist verification (embedded from check.sh) ──────────────────────────

run_checklist() {
  local _fix_mode=false
  [[ "${1:-}" == "--fix" ]] && _fix_mode=true

  if ! command -v yq >/dev/null 2>&1; then
    warn "yq not installed — skipping verification. Install: brew install yq"
    return 0
  fi

  local _checklist=""
  if [[ "$USE_LOCAL" == true && -f "$SCRIPT_DIR/checklist.yml" ]]; then
    _checklist="$SCRIPT_DIR/checklist.yml"
  else
    _checklist=$(mktemp)
    if ! curl -fsSL "${DARKFLOW_REPO}/checklist.yml?t=$(date +%s)" -o "$_checklist" 2>/dev/null; then
      warn "Could not fetch checklist.yml — skipping verification"
      return 0
    fi
  fi

  local _items_count
  _items_count=$(yq '.items | length' "$_checklist")

  # Use indexed arrays keyed by item index to avoid associative array issues
  local _missing_ids=()

  _q() { local _out; _out=$(yq -r "$1" "$_checklist" 2>/dev/null || echo ""); [[ "$_out" == "null" ]] && _out=""; echo "$_out"; }

  _module_active() {
    local _m="$1"
    # Check MODULES string (from .darkflow) and individual MOD_* vars
    [[ ",${MODULES}," == *",${_m},"* ]] && return 0
    case "$_m" in
      analytics)     [[ "$MOD_ANALYTICS"     == true ]] ;;
      observability) [[ "$MOD_OBSERVABILITY" == true ]] ;;
      gsc)           [[ "$MOD_GSC"           == true ]] ;;
      ads)           [[ "$MOD_ADS"           == true ]] ;;
      coolify)       [[ "$MOD_COOLIFY"       == true ]] ;;
      arch-review)   [[ "$MOD_ARCH_REVIEW"   == true ]] ;;
      mailbox)          [[ "$MOD_MAILBOX"          == true ]] ;;
      docs-audit)       [[ "$MOD_DOCS_AUDIT"       == true ]] ;;
      impeccable)    [[ "$MOD_IMPECCABLE"    == true ]] ;;
      fallow)        [[ "$MOD_ARCH_REVIEW"   == true ]] ;;  # retired: folded into arch-review
      ci-gate)       [[ "$MOD_CI_GATE"       == true ]] ;;
      *) return 1 ;;
    esac
  }

  # Collect field arrays (bash 3-compatible via parallel indexed arrays)
  declare -a _itype _ipath _itemplate _iexec _imarker _ikey _idefault \
             _icheck _ifix _iwhen _igroup _idesc _iroutine _icron _imodel _iengine _ienabled _iid

  local _i
  for (( _i = 0; _i < _items_count; _i++ )); do
    _iid[$_i]=$(_q ".items[$_i].id")
    _itype[$_i]=$(_q ".items[$_i].type")
    _ipath[$_i]=$(_q ".items[$_i].path")
    _itemplate[$_i]=$(_q ".items[$_i].template")
    _iexec[$_i]=$(_q ".items[$_i].executable")
    _imarker[$_i]=$(_q ".items[$_i].marker_start")
    _ikey[$_i]=$(_q ".items[$_i].key")
    _idefault[$_i]=$(_q ".items[$_i].default")
    _icheck[$_i]=$(_q ".items[$_i].check")
    _ifix[$_i]=$(_q ".items[$_i].fix")
    _iwhen[$_i]=$(_q ".items[$_i].when")
    _igroup[$_i]=$(_q ".items[$_i].group")
    _idesc[$_i]=$(_q ".items[$_i].desc")
    _iroutine[$_i]=$(_q ".items[$_i].routine_key")
    _icron[$_i]=$(_q ".items[$_i].cron")
    _imodel[$_i]=$(_q ".items[$_i].model")
    _iengine[$_i]=$(_q ".items[$_i].engine")
    _ienabled[$_i]=$(_q ".items[$_i].enabled")

    local _when="${_iwhen[$_i]}"
    if [[ -n "$_when" ]]; then
      case "$_when" in
        module.*)      _module_active "${_when#module.}" || continue ;;
        platform.macos) [[ "$DETECTED_OS" == macos ]] || continue ;;
        platform.linux) [[ "$DETECTED_OS" == linux ]] || continue ;;
      esac
    fi

    local _type="${_itype[$_i]}" _path="${_ipath[$_i]}" _present=false
    case "$_type" in
      file)       [[ -f "$_path" ]] && _present=true ;;
      dir)        [[ -d "$_path" ]] && _present=true ;;
      marker)
        [[ -f "$_path" ]] && grep -qF "${_imarker[$_i]}" "$_path" && _present=true ;;
      config-key)
        [[ -f "$_path" ]] && grep -q "^${_ikey[$_i]}=" "$_path" && _present=true ;;
      command)
        local _expr="${_icheck[$_i]//\$\{SLUG\}/${SLUG}}"
        eval "$_expr" >/dev/null 2>&1 && _present=true || true ;;
      routine)
        if [[ -f "$_path" ]]; then
          local _pval
          _pval=$(yq ".routines[\"${_iroutine[$_i]}\"]" "$_path" 2>/dev/null || echo "null")
          [[ "$_pval" != "null" && -n "$_pval" ]] && _present=true
        fi ;;
    esac
    $_present || _missing_ids+=("$_i")
  done

  local _total=${#_missing_ids[@]}
  echo ""
  echo -e "${BOLD}Installation check${RESET} ${DIM}(${_items_count} checks, ${_total} missing)${RESET}"

  if [[ $_total -eq 0 ]]; then
    echo -e "${GREEN}✓ All checks passed${RESET}"
    return 0
  fi

  echo ""
  for _idx in "${_missing_ids[@]}"; do
    echo -e "  ${RED}✗${RESET} ${_ipath[$_idx]:-${_icheck[$_idx]}}  ${DIM}— ${_idesc[$_idx]}${RESET}"
  done
  echo ""

  if [[ "$_fix_mode" != true ]]; then
    warn "Run install.sh --force to repair missing items."
    return 1
  fi

  # --dry-run means dry: report what is missing, change nothing. Without this the
  # fixers below create directories and copy templates during a preview, which is
  # exactly what someone runs --dry-run to avoid.
  if [[ "$DRY_RUN" == true ]]; then
    info "Would repair ${#_missing_ids[@]} missing item(s) — re-run without --dry-run to apply"
    return 0
  fi

  local _fixed=0 _skipped=0

  _chk_copy_template() {
    local _idx="$1"
    local _rel="${_itemplate[$_idx]:-${_ipath[$_idx]}}"
    local _dest="${_ipath[$_idx]}"
    mkdir -p "$(dirname "$_dest")"
    if [[ "$USE_LOCAL" == true && -f "$SOURCE_DIR/$_rel" ]]; then
      cp "$SOURCE_DIR/$_rel" "$_dest"
    else
      curl -fsSL "${DARKFLOW_REPO}/templates/${_rel}?t=$(date +%s)" -o "$_dest"
    fi
    [[ "${_iexec[$_idx]}" == "true" ]] && chmod +x "$_dest"
    success "  Restored: $_dest"
  }

  _chk_mkdir() {
    local _d="${_ipath[$1]}"
    mkdir -p "$_d"
    [[ ! -e "$_d/.gitkeep" ]] && touch "$_d/.gitkeep"
    success "  Created: $_d/"
  }

  _chk_append_config() {
    local _idx="$1" _key="${_ikey[$1]}" _def="${_idefault[$1]}" _file="${_ipath[$1]}"
    if [[ -z "$_def" ]]; then
      warn "  ${_key} missing in ${_file} — re-run install.sh"
      return 1
    fi
    echo "${_key}=${_def}" >> "$_file"
    success "  Added ${_key}=${_def} to ${_file}"
  }

  _chk_add_routine() {
    local _idx="$1"
    local _file="${_ipath[$_idx]}" _key="${_iroutine[$_idx]}"
    local _cron="${_icron[$_idx]}" _model="${_imodel[$_idx]:-sonnet}" _enabled="${_ienabled[$_idx]:-true}"
    local _engine="${_iengine[$_idx]:-claude}"
    if [[ ! -f "$_file" ]]; then
      warn "  $_file missing — re-run install.sh"
      return 1
    fi
    yq -i ".routines[\"${_key}\"] = {\"cron\": \"${_cron}\", \"model\": \"${_model}\", \"engine\": \"${_engine}\", \"enabled\": ${_enabled}}" "$_file"
    success "  Added routine ${_key} to ${_file}"
  }

  _chk_install_arch_skill() {
    if ! command -v npx >/dev/null 2>&1; then
      warn "  npx not found — install Node.js first"; return 1
    fi
    npx skills add https://github.com/mattpocock/skills --skill improve-codebase-architecture
  }

  _chk_regenerate_marker() {
    local _path="${_ipath[$1]}"
    case "$_path" in
      Makefile) sync_makefile ;;
      *) warn "  Unknown marker path: $_path"; return 1 ;;
    esac
  }

  _chk_add_darkflow_ref() {
    if [[ ! -f "CLAUDE.md" ]]; then
      { echo "# CLAUDE.md"; echo ""; echo "@.darkflow.d/claude.md"; } > CLAUDE.md
      success "  Created CLAUDE.md with Dark Flow reference"
    else
      echo "" >> CLAUDE.md
      echo "@.darkflow.d/claude.md" >> CLAUDE.md
      success "  Added @.darkflow.d/claude.md reference to CLAUDE.md"
    fi
  }

  for _idx in "${_missing_ids[@]}"; do
    local _handler="${_ifix[$_idx]}"
    if [[ -z "$_handler" ]]; then
      warn "  No fix handler for ${_iid[$_idx]:-item $_idx}"
      _skipped=$(( _skipped + 1 ))
      continue
    fi
    case "$_handler" in
      copy-template)      _chk_copy_template "$_idx"   && _fixed=$((_fixed+1)) || _skipped=$((_skipped+1)) ;;
      mkdir)              _chk_mkdir "$_idx"            && _fixed=$((_fixed+1)) || _skipped=$((_skipped+1)) ;;
      append-config)      _chk_append_config "$_idx"   && _fixed=$((_fixed+1)) || _skipped=$((_skipped+1)) ;;
      install-arch-skill) _chk_install_arch_skill      && _fixed=$((_fixed+1)) || _skipped=$((_skipped+1)) ;;
      add-routine)        _chk_add_routine "$_idx"     && _fixed=$((_fixed+1)) || _skipped=$((_skipped+1)) ;;
      regenerate-marker)  _chk_regenerate_marker "$_idx"  && _fixed=$((_fixed+1)) || _skipped=$((_skipped+1)) ;;
      add-darkflow-ref)   _chk_add_darkflow_ref          && _fixed=$((_fixed+1)) || _skipped=$((_skipped+1)) ;;
      *)
        warn "  Unknown handler '${_handler}' for ${_iid[$_idx]:-item $_idx}"
        _skipped=$(( _skipped + 1 )) ;;
    esac
  done

  echo ""
  echo -e "${BOLD}Verification done${RESET} — fixed ${GREEN}${_fixed}${RESET}, skipped ${YELLOW}${_skipped}${RESET} of ${_total}"
  [[ $_skipped -eq 0 ]] && return 0 || return 1
}

# ── Web UI sync ───────────────────────────────────────────────────────────────

# Registers this project (incl. its localPath) and pushes project metadata to the
# web UI via the global worker's --sync (run from the project dir, which the
# worker resolves from cwd). localPath is what lets the global worker discover it.
web_sync() {
  local _url
  _url=$(read_config webapp_url "$WEBAPP_URL")
  if [[ -n "$_url" && -x "${GLOBAL_DIR}/darkflow-run.sh" ]]; then
    if bash "${GLOBAL_DIR}/darkflow-run.sh" --sync >/dev/null 2>&1; then
      success "Registered project + synced metadata to web UI (${_url})"
    else
      info "Web UI sync skipped — run 'make df-sync' to retry"
    fi
  fi
}

# ── Reconcile docs/ against the reference layout (I1 · A8 · A11) ──────────────
# An existing project was laid out by an older Dark Flow. Bring it forward:
# migrate what has a new home, archive what has none, delete only derived files
# nothing reads. **Never delete anything a human wrote** — every doc move below is
# a move inside the repo, so git can undo all of it.

# Move src -> dest, creating the parent. Prints what it did. Never overwrites:
# a name that already exists at the destination keeps a `.old` suffix so both survive.
_reconcile_mv() {
  local src="$1" dest="$2"
  [[ -e "$src" ]] || return 0
  if [[ "$DRY_RUN" == true ]]; then
    info "Would move: ${src} → ${dest}"
    return 0
  fi
  mkdir -p "$(dirname "$dest")"
  if [[ -e "$dest" ]]; then
    dest="${dest%.md}.old.md"
    [[ -d "$src" ]] && dest="${dest%.old.md}.old"
  fi
  mv "$src" "$dest" && changed "moved ${src} → ${dest}"
}

reconcile_docs() {
  [[ -d docs ]] || return 0

  # ── A4: the old top-level layout has a new home under docs/state/ ───────────
  # These are live current-state documents. Archiving them would hide real
  # content and leave the next audit to rewrite it from nothing, so they are
  # MIGRATED, not archived — the plan's "archive a superseded layout" applies to
  # layouts with no successor, which is the insights/ case below.
  local _migrated=false
  if [[ -d docs/spec || -d docs/product || -d docs/design ]]; then
    _migrated=true
    header "Migrating docs/ to the state/ + logs/ layout"
    _reconcile_mv "docs/spec/architecture.md"  "docs/state/arch.md"
    _reconcile_mv "docs/product/hypotheses.md" "docs/state/hypotheses.md"
    local _d
    for _d in spec product design; do
      [[ -d "docs/${_d}" ]] || continue
      # move the directory's contents, not the directory, so a partially
      # migrated project (state/spec already there) merges instead of nesting
      local _f
      shopt -s dotglob nullglob
      for _f in "docs/${_d}"/*; do
        if [[ "$(basename "$_f")" == ".gitkeep" ]]; then
          [[ "$DRY_RUN" == false ]] && rm -f "$_f"
          continue
        fi
        _reconcile_mv "$_f" "docs/state/${_d}/$(basename "$_f")"
      done
      shopt -u dotglob nullglob
      # A dry run must not touch the filesystem — and here it would, because
      # nothing was actually moved out, so an already-empty dir would be removed.
      [[ "$DRY_RUN" == false ]] && rmdir "docs/${_d}" 2>/dev/null \
        && dim "removed empty docs/${_d}/"
    done
  fi

  # ── A3/A8/A12: layers nothing writes any more go to the archive ─────────────
  # docs/insights/  — per-routine snapshots, superseded by the daily log. All of
  #                   it, qualitative/ included: interviews are source material,
  #                   what they changed belongs in state/, not in docs/.
  # docs/decisions/ — ADRs, superseded by the `## Decisions` table in state/arch.md.
  # docs/state/design/ is deliberately NOT touched: it is dropped from the
  # scaffolding, but an existing one may hold real assets a human put there.
  local -a _stale=()
  local _dir
  # Subfolders AND loose snapshot files — a stray docs/insights/x.md would
  # otherwise keep the folder alive forever.
  for _dir in docs/insights/*; do
    [[ -e "$_dir" ]] || continue
    [[ "$(basename "$_dir")" == ".gitkeep" ]] && continue
    _stale+=("$_dir")
  done
  # An empty folder (or one holding just .gitkeep) is not worth archiving.
  # `|| true`: with `set -euo pipefail`, find exits 1 when docs/decisions/ is absent
  # — which it is for every already-migrated project — and a bare assignment from a
  # failing command substitution kills the installer at step 1/4.
  _dir=$(find docs/decisions -type f ! -name '.gitkeep' 2>/dev/null | head -1 || true)
  if [[ -n "$_dir" ]]; then _stale+=("docs/decisions/"); fi

  if [[ ${#_stale[@]} -gt 0 ]]; then
    header "Retired doc folders found (${#_stale[@]})"
    for _dir in "${_stale[@]}"; do dim "$_dir"; done
    echo ""
    dim "Nothing writes these any more — routines append to docs/logs/, and a"
    dim "decision is a line in docs/state/arch.md. They move to docs/_archive/;"
    dim "nothing is deleted."
    local _yn="y"
    if [[ "$NON_INTERACTIVE" == false && -t 0 && "$DRY_RUN" == false ]]; then
      read -rp "  Move them to docs/_archive/? [Y/n]: " _yn
      _yn="${_yn:-y}"
    fi
    case "$_yn" in
      [Yy]*) for _dir in "${_stale[@]}"; do
               if [[ "$_dir" == "docs/decisions/" ]]; then
                 _reconcile_mv "docs/decisions" "docs/_archive/decisions"
               else
                 _reconcile_mv "$_dir" "docs/_archive/insights/$(basename "$_dir")"
               fi
             done ;;
      *)     info "Left in place — re-run install.sh to archive them later" ;;
    esac
  fi

  # Whatever is left of the two folders is scaffolding we created ourselves
  # (.gitkeep, an empty dir) — no human content, so it goes without asking.
  if [[ "$DRY_RUN" == false ]]; then
    for _dir in docs/insights docs/decisions; do
      [[ -d "$_dir" ]] || continue
      find "$_dir" -type f ! -name '.gitkeep' | grep -q . && continue
      rm -rf "$_dir" && dim "removed empty ${_dir}/"
    done
  fi

  # ── A11: metrics files no routine writes any more ───────────────────────────
  # Derived data, gitignored, and the ONLY deletion this function performs. The
  # worker forwards exactly three of these, and reads ads.json for adsSpend7d (the
  # profit snapshot); a file left behind by a merged or dropped routine would keep
  # a widget frozen on its last value.
  local _metrics=".darkflow.d/state/metrics"
  if [[ -d "$_metrics" ]]; then
    local _keep=" analytics.json security.json architecture.json ads.json "
    local -a _orphans=()
    local _m
    for _m in "$_metrics"/*.json; do
      [[ -f "$_m" ]] || continue
      [[ "$_keep" == *" $(basename "$_m") "* ]] || _orphans+=("$_m")
    done
    if [[ ${#_orphans[@]} -gt 0 ]]; then
      if [[ "$DRY_RUN" == true ]]; then
        info "Would delete ${#_orphans[@]} orphaned metrics file(s): ${_orphans[*]##*/}"
      else
        rm -f "${_orphans[@]}"
        changed "Deleted ${#_orphans[@]} orphaned metrics file(s) nothing forwards: ${_orphans[*]##*/}"
      fi
    fi
  fi

  [[ "$_migrated" == true ]] && dim "Review the moves with 'git status' before committing."
  return 0
}

# ══════════════════════════════════════════════════════════════════════════════
# Stages
# ══════════════════════════════════════════════════════════════════════════════

# ── 1. Directory structure ────────────────────────────────────────────────────

header "1/4  Docs structure"

reconcile_docs

# A4: docs/state/ is "how things are right now", overwritten in place.
#     docs/logs/ is "what happened", appended and never rewritten.
make_dir "docs/state/product"
make_dir "docs/state/spec/flows"
make_dir "docs/logs"
make_dir ".darkflow.d"
make_dir ".darkflow.d/state"

# No per-module snapshot dirs any more: every routine appends to docs/logs/ (A3),
# and a decision is a line in docs/state/arch.md — no decisions/ folder.

# ── 2. Template files ─────────────────────────────────────────────────────────

header "2/4  Template files"

# These four are Dark Flow-managed workflow docs (mechanism, not project content),
# @-included into CLAUDE.md. They must always track upstream — otherwise a
# pre-migration copy keeps feeding stale "create a GitHub issue" instructions to
# every session. Marked infrastructure (always_update=true) so they self-heal.
smart_update_template "docs/README.md"             "docs/README.md"         "" "true"
smart_update_template "docs/agent-workflow.md"     "docs/agent-workflow.md" "" "true"
smart_update_template "docs/tasks.md"              "docs/tasks.md"          "" "true"
smart_update_template "docs/auto-approve.md"       "docs/auto-approve.md"   "" "true"
[[ "$MOD_CI_GATE" == true ]] && smart_update_template "docs/ci-runner.md" "docs/ci-runner.md"
# A/B mechanism for top-of-funnel hypotheses — mechanism, not project content, so it tracks upstream.
[[ "$MOD_ANALYTICS" == true ]] && smart_update_template "docs/ab-test.md" "docs/ab-test.md" "" "true"

[[ "$DRY_RUN" == false && -f "docs/README.md" ]] && inject_name "docs/README.md"

# The worker, slash commands, the config fetcher (get-config.sh), the task CLI
# (df) and the mailbox scripts are all installed once into ~/.darkflow/ + user
# scope by global_bootstrap (below) — projects no longer carry any operational
# scripts. The only per-project files Dark Flow writes are docs scaffolding and
# the CLAUDE.md include.

# Install / refresh the single global worker + all user-scope slash commands, and
# clean up any legacy per-project worker/command copies left by older installs.
global_bootstrap

# ── 3. Register project (Web UI = source of truth) ────────────────────────────

header "3/4  Config"

if [[ "$DRY_RUN" == false ]]; then
  _local_mods=""
  [[ "$MOD_ANALYTICS"     == true ]] && _local_mods="${_local_mods}analytics,"
  [[ "$MOD_OBSERVABILITY" == true ]] && _local_mods="${_local_mods}observability,"
  [[ "$MOD_GSC"           == true ]] && _local_mods="${_local_mods}gsc,"
  [[ "$MOD_ADS"           == true ]] && _local_mods="${_local_mods}ads,"
  [[ "$MOD_COOLIFY"       == true ]] && _local_mods="${_local_mods}coolify,"
  [[ "$MOD_ARCH_REVIEW"   == true ]] && _local_mods="${_local_mods}arch-review,"
  [[ "$MOD_MAILBOX"       == true ]] && _local_mods="${_local_mods}mailbox,"
  [[ "$MOD_DOCS_AUDIT"        == true ]] && _local_mods="${_local_mods}docs-audit,"
  [[ "$MOD_IMPECCABLE"        == true ]] && _local_mods="${_local_mods}impeccable,"
  [[ "$MOD_CI_GATE"           == true ]] && _local_mods="${_local_mods}ci-gate,"
  register_project "${_local_mods%,}"

  # Integration credentials — always live in the project's main .env. We append
  # only the keys that aren't already there, so re-runs never clobber values the
  # user edited by hand.
  if [[ -n "$OBS_URL" || -n "$OBS_API_KEY" || -n "$MAILBOX_IMAP_HOST" || -n "$OP_CLIENT_ID" ]]; then
    touch .env
    _env_new=""
    _env_add() { # _env_add KEY VALUE [COMMENT]
      local k="$1" v="$2" c="${3:-}"
      [[ -z "$v" ]] && return
      grep -q "^${k}=" .env 2>/dev/null && return  # keep existing value
      [[ -n "$c" ]] && _env_new+="${c}"$'\n'
      _env_new+="${k}=${v}"$'\n'
    }
    if [[ -n "$OBS_URL" || -n "$OBS_API_KEY" ]]; then
      _env_add OBSERVABILITY_URL "$OBS_URL" "# ${OBS_TOOL:-Observability}"
      _env_add OBSERVABILITY_API_KEY "$OBS_API_KEY"
    fi
    if [[ -n "$MAILBOX_IMAP_HOST" ]]; then
      _env_add MAILBOX_IMAP_HOST "$MAILBOX_IMAP_HOST" "# Mailbox — IMAP (incoming)"
      _env_add MAILBOX_IMAP_PORT "${MAILBOX_IMAP_PORT:-993}"
      _env_add MAILBOX_IMAP_USER "$MAILBOX_IMAP_USER"
      _env_add MAILBOX_IMAP_PASSWORD "$MAILBOX_IMAP_PASSWORD"
      _env_add MAILBOX_SMTP_HOST "$MAILBOX_SMTP_HOST" "# Mailbox — SMTP (outgoing replies)"
      _env_add MAILBOX_SMTP_PORT "${MAILBOX_SMTP_PORT:-587}"
      _env_add MAILBOX_SMTP_USER "$MAILBOX_SMTP_USER"
      _env_add MAILBOX_SMTP_PASSWORD "$MAILBOX_SMTP_PASSWORD"
    fi
    if [[ -n "$OP_CLIENT_ID" ]]; then
      _env_add OPENPANEL_API_URL "$OP_API_URL" "# OpenPanel — read client for ~/.darkflow/openpanel"
      _env_add OPENPANEL_READ_CLIENT_ID "$OP_CLIENT_ID"
      _env_add OPENPANEL_READ_CLIENT_SECRET "$OP_CLIENT_SECRET"
      _env_add OPENPANEL_PROJECT_ID "$OP_PROJECT_ID"
    fi
    if [[ -n "$_env_new" ]]; then
      { echo ""; echo "# Dark Flow — integration credentials"; printf '%s' "$_env_new"; } >> .env
      success "Credentials appended to .env (git-ignored)"
    else
      success "Integration credentials already present in .env"
    fi
    grep -qxF ".env" .gitignore 2>/dev/null || echo ".env" >> .gitignore
  fi

  # .gitignore entries
  for _gi in ".darkflow.d/state/" ".darkflow.d/mailbox/state/" ".darkflow.d/*.log"; do
    grep -qF "$_gi" .gitignore 2>/dev/null || { echo "$_gi" >> .gitignore; success "Added ${_gi} to .gitignore"; }
  done
fi


# ── 5. CLAUDE.md, Makefile ────────────────────────────────────────────────────

header "4/4  CLAUDE.md, Makefile"
sync_claude_md
sync_makefile

# ── Legacy per-project scheduler cleanup ──────────────────────────────────────
# Dark Flow used to run one dispatcher per project (started by a per-slug launchd
# job or crontab line). The single global worker (com.darkflow.worker) replaces
# them, so remove any per-project scheduler left over from older installs.

if [[ "$DRY_RUN" == false ]]; then
  if [[ "$DETECTED_OS" == "macos" ]]; then
    _plist="$HOME/Library/LaunchAgents/com.darkflow.${SLUG}.plist"
    if [[ -f "$_plist" ]]; then
      launchctl unload "$_plist" 2>/dev/null || true
      rm -f "$_plist"
      success "Removed legacy per-project launchd job: com.darkflow.${SLUG}"
    fi
  elif [[ "$DETECTED_OS" == "linux" ]]; then
    if crontab -l 2>/dev/null | grep -q "# darkflow:${SLUG}"; then
      (crontab -l 2>/dev/null | grep -v "# darkflow:${SLUG}") | crontab -
      success "Removed legacy per-project crontab entry: darkflow:${SLUG}"
    fi
  fi
  # Drop the obsolete `scheduler` module marker from .darkflow if present.
  if [[ "$MODULES" == *"scheduler"* && -f .darkflow ]]; then
    if [[ "$(uname)" == "Darwin" ]]; then
      sed -i '' "s/,scheduler//g; s/scheduler,//g; s/^modules=scheduler$/modules=/" .darkflow
    else
      sed -i "s/,scheduler//g; s/scheduler,//g; s/^modules=scheduler$/modules=/" .darkflow
    fi
  fi
fi

# ── Architecture review skill ─────────────────────────────────────────────────

if [[ "$MOD_ARCH_REVIEW" == true && "$DRY_RUN" == false ]]; then
  if ! command -v npx &>/dev/null; then
    warn "npx not found — install Node.js to use the architecture review skill"
  else
    info "Installing improve-codebase-architecture skill..."
    npx skills add https://github.com/mattpocock/skills --skill improve-codebase-architecture 2>&1 \
      && success "Skill installed — use /improve-codebase-architecture in Claude Code" \
      || warn "Skill install failed. Run manually: npx skills add https://github.com/mattpocock/skills --skill improve-codebase-architecture"
  fi
fi

# ── Code health (fallow) skill ────────────────────────────────────────────────

if [[ "$MOD_ARCH_REVIEW" == true && "$DRY_RUN" == false ]]; then
  if ! command -v git &>/dev/null; then
    warn "git not found — cannot install the fallow skill"
  elif [[ -d "$HOME/.claude/skills/fallow" ]]; then
    info "fallow skill already installed — skipping"
  else
    info "Installing fallow skill..."
    _fallow_tmp="$(mktemp -d)"
    if git clone --depth 1 https://github.com/fallow-rs/fallow-skills.git "$_fallow_tmp/fallow-skills" >/dev/null 2>&1; then
      mkdir -p "$HOME/.claude/skills"
      cp -R "$_fallow_tmp/fallow-skills/fallow/skills/fallow" "$HOME/.claude/skills/fallow" \
        && success "fallow skill installed — the architecture review uses it for the code-health step" \
        || warn "fallow skill copy failed. Install manually: https://github.com/fallow-rs/fallow-skills"
    else
      warn "fallow skill clone failed. Install manually: https://github.com/fallow-rs/fallow-skills"
    fi
    rm -rf "$_fallow_tmp"
  fi
fi

# ── Verification ──────────────────────────────────────────────────────────────

header "Verification"
run_checklist --fix || true

# ── Web UI sync ───────────────────────────────────────────────────────────────

web_sync

# ── Done ──────────────────────────────────════════════════════════════════════

echo ""
if [[ "$DRY_RUN" == true ]]; then
  echo -e "${YELLOW}Dry run complete — no changes were applied. Remove --dry-run to apply.${RESET}"
elif [[ "$MODE" == "fresh" ]]; then
  echo -e "${GREEN}${BOLD}Dark Flow installed (v${LATEST_VERSION}) in ${TARGET_DIR}${RESET}"
  echo ""
  echo "Next steps:"
  echo "  1. Fill in docs/state/product/ — what are you building and for whom"
  echo "  2. Fill in docs/state/spec/    — user flows, screens, data model"
  echo "  3. Fill in docs/state/arch.md   — system map + the ## Decisions table"
  echo "  4. Commit: git add docs/ CLAUDE.md .darkflow.d/claude.md && git commit -m 'chore: install dark-flow'"
  echo "  5. Open ${WEBAPP_URL} in a browser — projects sync automatically"
else
  echo -e "${GREEN}${BOLD}Dark Flow updated to v${LATEST_VERSION}${RESET}"
  echo ""
  echo "Commit the changes:"
  echo "  git add .darkflow.d/claude.md docs/ CLAUDE.md Makefile"
  echo "  git commit -m 'chore: update dark-flow to ${LATEST_VERSION}'"
fi

echo ""
echo -e "${BOLD}Routines${RESET}"
echo ""
echo -e "  ${DIM}Which routines are enabled, and on what schedule, lives in exactly one place:"
echo -e "  ${WEBAPP_URL} → this project → Settings → Routine schedule.${RESET}"
echo ""
echo -e "  ${DIM}One global worker (~/.darkflow/darkflow-run.sh) services every project."
echo -e "  Start it yourself (no auto-start), then it runs until you stop it:${RESET}"
echo -e "  Start worker:  ${DIM}nohup ${BASH_BIN} ~/.darkflow/darkflow-run.sh >/dev/null 2>> ~/.darkflow/worker.err.log &${RESET}"
echo -e "  Stop worker:   ${DIM}pkill -f ~/.darkflow/darkflow-run.sh${RESET}"
echo ""
echo -e "  Run one routine:  ${DIM}~/.darkflow/darkflow-run.sh <name>   (from this project dir)${RESET}"
echo -e "  Show status:      ${DIM}~/.darkflow/darkflow-run.sh --list   (from this project dir)${RESET}"
echo -e "  Dry run:          ${DIM}~/.darkflow/darkflow-run.sh --dry-run (from this project dir)${RESET}"
echo ""
