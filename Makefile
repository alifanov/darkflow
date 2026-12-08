.PHONY: help up down web web-screen web-screen-stop logs restart ps db-shell docker-up \
        worker-run worker-start worker-reload worker-stop worker-status worker-logs \
        web-stop reload web-launchd

WORKER := $(HOME)/.darkflow/darkflow-run.sh
WEB_PORT ?= 5555
WEB_SCREEN := dfweb
WEB_EXIT_LOG := $(HOME)/.darkflow/web-exit.log
UID_ := $(shell id -u)
WEB_SVC := gui/$(UID_)/com.darkflow.web
WORKER_SVC := gui/$(UID_)/com.darkflow.worker

help: ## Show available targets
	@grep -E '^[a-zA-Z_-]+:.*##' $(MAKEFILE_LIST) | awk 'BEGIN {FS=":.*##"}; {printf "  \033[36m%-15s\033[0m %s\n", $$1, $$2}'

up: ## Start Postgres in the background (webapp runs on the host — see `make web`)
	docker compose up -d

web: ## Build and run the webapp INTERACTIVELY in your shell (http://localhost:5555) — required for the cmux launch buttons
	@-launchctl bootout $(WEB_SVC) 2>/dev/null || true
	@pid=$$(/usr/sbin/lsof -ti tcp:$(WEB_PORT) -sTCP:LISTEN 2>/dev/null); \
	if [ -n "$$pid" ]; then echo "freeing :$(WEB_PORT) (pid $$pid)"; kill $$pid 2>/dev/null; /bin/sleep 1; fi
	cd webapp && pnpm exec prisma migrate deploy && pnpm build && PORT=$(WEB_PORT) pnpm start

web-launchd: ## Build + run the webapp under launchd — survives reboot/crash, but the cmux buttons don't work (use `make web` for them)
	@WEB_PORT=$(WEB_PORT) bash scripts/web-launchd.sh

# Same as `make web`, but detached: the server lives in its own screen session, so
# closing the tab (or a stray Ctrl-C) can't reach it, and a restart loop brings it
# back ~2s after any death. Still YOUR interactive session, so cmux buttons work.
# Every death is appended to ~/.darkflow/web-exit.log with its exit code:
# 143 = SIGTERM from outside · 137 = OOM · 0 = graceful shutdown request.
web-screen: ## Build + run the webapp detached in a screen session, auto-restarting (survives closing the tab)
	@-launchctl bootout $(WEB_SVC) 2>/dev/null || true
	@-screen -S $(WEB_SCREEN) -X quit >/dev/null 2>&1 || true
	@pid=$$(/usr/sbin/lsof -ti tcp:$(WEB_PORT) -sTCP:LISTEN 2>/dev/null); \
	if [ -n "$$pid" ]; then echo "freeing :$(WEB_PORT) (pid $$pid)"; kill $$pid 2>/dev/null; /bin/sleep 1; fi
	cd webapp && pnpm exec prisma migrate deploy && pnpm build
	@screen -dmS $(WEB_SCREEN) bash -c 'cd $(CURDIR)/webapp && while true; do \
	  PORT=$(WEB_PORT) pnpm start; \
	  echo "$$(date "+%F %T") exit=$$?" >> $(WEB_EXIT_LOG); \
	  sleep 2; \
	done'
	@echo "webapp detached in screen '$(WEB_SCREEN)' — http://localhost:$(WEB_PORT)"
	@echo "  live logs:  screen -r $(WEB_SCREEN)   (detach again: Ctrl-A D)"
	@echo "  deaths:     cat $(WEB_EXIT_LOG)"
	@echo "  stop:       make web-screen-stop"

web-screen-stop: ## Stop the detached screen webapp (and its restart loop)
	-screen -S $(WEB_SCREEN) -X quit

docker-up: ## Start Postgres + webapp in Docker (no cmux launch button; http://localhost:5555)
	docker compose --profile docker up -d

down: ## Stop all services
	docker compose down

logs: ## Stream Docker logs (Ctrl-C to stop)
	docker compose logs -f

restart: ## Restart Docker services
	docker compose restart

ps: ## Show running containers and their status
	docker compose ps

db-shell: ## Open a psql shell inside the Postgres container
	docker compose exec db psql -U darkflow darkflow

worker-run: ## Run the global Dark Flow worker in the foreground (live logs; Ctrl-C to stop)
	@if [ ! -f "$(WORKER)" ]; then echo "Worker not installed at $(WORKER) — run install.sh --self-update first."; exit 1; fi
	@if pgrep -f "$(WORKER)" >/dev/null 2>&1; then \
		echo "Worker already running in the background (PID $$(pgrep -f "$(WORKER)" | head -1)). Stop it first: make worker-stop"; exit 1; \
	fi
	bash "$(WORKER)"

worker-start: ## Start the global Dark Flow worker under launchd (auto-restart, survives reboot/logout)
	@if [ ! -f "$(WORKER)" ]; then echo "Worker not installed at $(WORKER) — run install.sh in a project first."; exit 1; fi
	launchctl bootstrap gui/$(UID_) $(HOME)/Library/LaunchAgents/com.darkflow.worker.plist
	@echo "Worker running under launchd. Logs: ~/.darkflow/worker.log (+ worker.out.log/worker.err.log)"

worker-reload: ## Restart the launchd-supervised worker in place
	launchctl kickstart -k $(WORKER_SVC)

worker-stop: ## Stop the launchd-supervised worker
	-launchctl bootout $(WORKER_SVC)

worker-status: ## Show launchd status of the worker + last log lines
	-launchctl print $(WORKER_SVC) 2>&1 | grep -E "state|pid" || echo "Not loaded"
	@tail -n 5 "$(HOME)/.darkflow/worker.log" 2>/dev/null || true

worker-logs: ## Tail the global worker log (Ctrl-C to stop)
	@tail -f "$(HOME)/.darkflow/worker.log"

# Stop the webapp wherever it runs under launchd (the plist stays: it comes back
# after a reboot — delete ~/Library/LaunchAgents/com.darkflow.web.plist to stop that).
web-stop: ## Boot out the launchd-supervised webapp
	-launchctl bootout $(WEB_SVC)

reload: ## Install this checkout's worker/df/commands into ~/.darkflow, rebuild + restart the webapp the way it runs now, then restart the worker
	@# Without this the worker restarts on the OLD ~/.darkflow scripts. Files are swapped by mv,
	@# so the still-running worker is not disturbed before the kickstart below.
	@bash install.sh --self-update --yes >/dev/null && echo "~/.darkflow updated to $$(cat VERSION)"
	@# The screen session wins over a leftover web plist: rebuilding under launchd would
	@# take :5555 and leave the screen loop restarting forever.
	@if screen -ls 2>/dev/null | grep -q "\.$(WEB_SCREEN)[[:space:]]"; then \
	  $(MAKE) --no-print-directory web-screen; \
	elif [ -f $(HOME)/Library/LaunchAgents/com.darkflow.web.plist ]; then \
	  WEB_PORT=$(WEB_PORT) bash scripts/web-launchd.sh; \
	else \
	  echo "Now run  make web  (interactive, cmux buttons) or  make web-launchd  (survives reboot)."; \
	fi
	@# Last, so the first tick finds the webapp up (not mid-build: every project would SKIP).
	@launchctl kickstart -k $(WORKER_SVC) 2>/dev/null || launchctl bootstrap gui/$(UID_) $(HOME)/Library/LaunchAgents/com.darkflow.worker.plist
	@echo "worker running under launchd (logs: make worker-logs)."

# darkflow:start
# Dark Flow — managed block. Regenerated by install.sh/update.sh. Do not edit between the markers.
.PHONY: df-help df-list df-sync df-force-install

df-help:  ## Dark Flow: list available df-* targets
	@grep -E '^df-[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort \
	  | awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-26s\033[0m %s\n",$$1,$$2}'

df-list:  ## show this project's routine status (the global worker runs them automatically)
	~/.darkflow/darkflow-run.sh --list

df-sync:  ## push this project's GitHub issues + metadata to the web UI
	~/.darkflow/darkflow-run.sh --sync

df-force-install:  ## force-reinstall Dark Flow from remote (overwrites templates)
	bash <(curl -fsSL https://raw.githubusercontent.com/alifanov/darkflow/main/install.sh) --force --yes
# darkflow:end
