#!/usr/bin/env bash
# Run the webapp under launchd (RunAtLoad + KeepAlive): it comes back after a reboot
# or a crash with nobody at the keyboard. Trade-off: cmux's control socket rejects
# launchd-detached processes, so the dashboard's "Open in cmux" buttons do nothing
# while it runs this way — `make web` (interactive) brings them back.
# Run from YOUR terminal (keychain/session), never from an agent.
set -euo pipefail
cd "$(dirname "$0")/.."
REPO="$(pwd)"
PORT="${WEB_PORT:-5555}"
LA="$HOME/Library/LaunchAgents"
PLIST="$LA/com.darkflow.web.plist"
SVC="gui/$(id -u)/com.darkflow.web"
LOGDIR="$HOME/.darkflow"
PNPM="$(command -v pnpm)"
# Same PATH as the worker's agent (reaches node), else the current shell's.
LDPATH="$(/usr/libexec/PlistBuddy -c 'Print :EnvironmentVariables:PATH' "$LA/com.darkflow.worker.plist" 2>/dev/null || echo "$PATH")"

# Stop whatever serves the port first — never rebuild .next under a running server.
launchctl bootout "$SVC" 2>/dev/null || true
screen -S dfweb -X quit >/dev/null 2>&1 || true
# `make web-screen` restart loops whose screen is gone would grab the port right back.
loops="$(pgrep -f "cd ${REPO}/webapp && while true; do" || true)"
if [[ -n "$loops" ]]; then echo "stopping web-screen restart loop(s): $(echo $loops)"; for l in $loops; do pkill -P "$l" 2>/dev/null || true; done; kill $loops 2>/dev/null || true; fi
pid="$(/usr/sbin/lsof -ti "tcp:$PORT" -sTCP:LISTEN 2>/dev/null || true)"
if [[ -n "$pid" ]]; then echo "freeing :$PORT (pid $pid)"; kill $pid 2>/dev/null || true; sleep 1; fi

# Migrations before the build: prerender queries the DB, so a new table must exist first.
(cd webapp && "$PNPM" exec prisma migrate deploy && "$PNPM" build)

mkdir -p "$LA" "$LOGDIR"
cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>Label</key>
	<string>com.darkflow.web</string>
	<key>WorkingDirectory</key>
	<string>${REPO}/webapp</string>
	<key>ProgramArguments</key>
	<array>
		<string>/bin/sh</string>
		<string>-c</string>
		<string>echo "=== up \$(date) (launchd) ===" &gt;&gt; ${LOGDIR}/web.out.log; exec ${PNPM} start</string>
	</array>
	<key>EnvironmentVariables</key>
	<dict>
		<key>PATH</key>
		<string>${LDPATH}</string>
		<key>PORT</key>
		<string>${PORT}</string>
	</dict>
	<key>RunAtLoad</key>
	<true/>
	<key>KeepAlive</key>
	<true/>
	<key>ThrottleInterval</key>
	<integer>10</integer>
	<key>StandardOutPath</key>
	<string>${LOGDIR}/web.out.log</string>
	<key>StandardErrorPath</key>
	<string>${LOGDIR}/web.err.log</string>
</dict>
</plist>
EOF
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "webapp under launchd — http://localhost:$PORT (logs: $LOGDIR/web.out.log, web.err.log)"
echo "cmux buttons need the interactive webapp: make web"
