# План реализации: автономный цикл Dark Flow (по архитектуре v0.21)

Источник: «Dark Flow: архитектура автономного цикла · v0.21». Ниже то же разбиение на 5 фаз,
разложенное на PR-размерные шаги с файлами и критерием готовности. Каждая фаза — отдельный
минорный релиз (4.47 … 4.51), полезна сама по себе и не ломает текущий режим.

## Что уже есть в коде (не делать заново)

- [x] `Project.mergeStrategy` (по умолчанию `pr`), `Project.active` (пауза проекта), `Project.stagingUrl`
- [x] `AnalyticsSnapshot.revenue7d`, `adsSpend7d`
- [x] Движок `codex` в воркере (`darkflow-run.sh`, `codex exec`), `RoutineConfig.engine`
- [x] `RoutineLog.costUsd/totalTokens`, реестр `templates/docs/state/hypotheses.md` (tracking/testing/…)
- [x] Каталог рутин — `webapp/src/lib/routines.ts`

## Фаза 0 — проверки до старта (1 вечер)

- [x] **П5** (2026-11-29): подтверждён на машине владельца. Хук `PreToolUse` из проектного `.claude/settings.json` с `permissionDecision: "deny"` блокирует `Bash` даже под `claude -p --permission-mode bypassPermissions` — агент получил отказ с причиной из хука, файл не создан. Значит, запретные зоны держатся двумя слоями: хук (не даёт агенту выполнить действие) + проверка diff воркером перед merge (шаг 4.5). Хук-скрипт печатает `{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"…"}}` и выходит с 0.
- [x] **Codex readiness** (2026-11-29): `codex exec --sandbox read-only -m gpt-6.2-sol -c model_reasoning_effort=high` отвечает и сам запускает команды (П1 подтверждён на деле). Грабли: CLI 0.141 не видел каталог моделей → нужен ≥ 0.172; дефолт `gpt-5.5` в `~/.codex/config.toml` на Plus больше недоступен (`model_not_in_accessible_catalog`). Для фазы 3: `check_verifier()` в воркере = проверка версии CLI + пробный `codex exec` с явным `-m`, модель передавать всегда явно, не полагаться на дефолт конфига.
- [x] **Пилот — `pageradar`** (pageradar.app, решение владельца 2026-11-29). Покрывает почти все сценарии: модули `analytics`, `gsc`, `ads` (Google Ads MCP уже подключён), `mailbox`, `observability`, `coolify`. Что подготовить по ходу фаз:
  - фаза 1: нет `.darkflow.d/revenue.sh` → написать хук выручки через Polar (`@polar-sh/sdk`, `lib/polar.ts`), печатает `"<amount> <currency>"` за 7 дней;
  - фаза 3: `mergeStrategy=direct` → переключить на `pr`; ветка `master`;
  - staging нет → вторая точка проверки идёт по живому сайту после выката, провал = revert;
  - в `docs/state/hypotheses.md` уже есть записи — мигрировать их на новые поля (фаза 2).

## Фаза 1 — прибыль как метрика (4.47)

**✅ Сделано 2026-11-29 (4.47.0).** Что вышло на деле (отличается от первой редакции шагов):

| # | Шаг | Файлы |
|---|---|---|
| 1.1 | ✅ Миграция `20261129120000_add_profit_snapshot` (только `ADD COLUMN`): `AnalyticsSnapshot.otherSpend7d / fixedCosts7d / costUsd7d / profit7d`, `Project.fixedCostsMonthly`. Вместо отдельных «каталоги» и «подписки» — две корзины: разовые траты (`otherSpend7d`, из `docs/state/spend.csv`) и постоянные (`fixedCostsMonthly` в настройках). `guard Json?` не заводился — сторожевые метрики описаны в `metrics.md` → *Guard metrics* и читаются аудитами из своих источников (`uptime-check`, `observability-check`, воронка), в снапшот не пишутся | `schema.prisma` |
| 1.2 | ✅ Хук выручки обязательный: воркер поднимает алерт `revenue-hook-missing` для проекта с модулем `analytics` без `.darkflow.d/revenue.sh` | `darkflow-run.sh`, `analytics-review.md` |
| 1.3 | ✅ `profit7d = revenue7d − adsSpend7d − otherSpend7d − fixedCosts7d` считает `/api/ingest`; `costUsd7d` — сумма `RoutineLog` за 7 дней, справочно, в прибыль не входит. Воркер подмешивает `adsSpend7d` (из `ads.json` `spend7d`) и `otherSpend7d` (`spend.csv`) | `api/ingest/route.ts`, `darkflow-run.sh`, `ads-review.md` |
| 1.4 | ✅ Колонка «Profit 7d» в списке проектов + строка с разбивкой в шапке проекта; поле «Fixed costs, $ / month» в настройках | `page.tsx`, `ProjectRow.tsx`, `projects/[id]/page.tsx`, `ProjectSettingsForm.tsx` |
| 1.5 | ✅ В `metrics.md` секции «Profit» и «Guard metrics»; шаблон `docs/state/spend.csv` | `templates/docs/state/` |
| пилот | ✅ `pageradar/.darkflow.d/revenue.sh` — net revenue из Polar metrics API (`0 USD` за 7 дней, `115.34 USD` за 90) | pageradar |

Известные ограничения: все суммы считаются в USD; `ads-review` идёт раз в неделю, поэтому `adsSpend7d` между прогонами — значение последнего прогона.

**Готово:** прибыль за 7 дней видна в Web UI по каждому проекту — проверено на временном инстансе (pageradar: profit 0, tokens $10.96; формула на тестовых числах 100 − 7.25 − 61.5 − 7 = 24.25).

## Фаза 2 — замыкание гипотезы (4.48)

**✅ Сделано 2026-11-29 (4.48.0).**

| # | Шаг | Как сделано | Файлы |
|---|---|---|---|
| 2.1 | ✅ Поля и статус `measuring` | Статус машиночитаемый: `testing until YYYY-MM-DD` / `measuring until YYYY-MM-DD` — работает и в ячейке таблицы, и в строке списка, на любом языке записи. Обязательные поля: Metric, Baseline, Method, Surface, Owner audit, Minimum data, Rollback, Money spent, Source, Tasks. Closed получил колонки «метрика до → после» и «деньги» | `templates/docs/state/hypotheses.md` |
| 2.2 | ✅ Жизненный цикл, окна, минимум данных, правило вердикта | Всё в `agent-workflow.md` — он обновляется из upstream при self-update, а реестр проекта нет | `templates/docs/agent-workflow.md` |
| 2.3 | ✅ Шаг «Вердикты» первым делом | `Step 1.5` в трёх аудитах-владельцах; `testing` с прошедшей датой → проверить, выкачено ли, и перевести в `measuring` | `analytics-review.md`, `seo-check.md`, `ads-review.md` |
| 2.4 | ✅ Ранний сигнал SEO | 7–10 дней: индексация + первые клики; итог по кликам в конце окна 28 дней | `seo-check.md` |
| 2.5 | ✅ A/B | Флаг `ab_<id>` в cookie 50/50, лучше на сервере; `variant` глобальным свойством в событиях; вердикт только в срок; проигравший вариант и флаг удаляются в той же задаче. Ставится с модулем `analytics` | `templates/docs/ab-test.md`, `install.sh` |
| 2.6 | ✅ Порог только для дорогого | Дешёвое и обратимое — с первого наблюдения | `agent-workflow.md`, `install.sh` (Observation → task), `analytics-review.md` |
| 2.7 | ✅ Один `measuring` на поверхность | Правило «Blocked by an experiment» расширено на `measuring` | `analytics-review.md` |
| готово | ✅ Просроченные видны | Воркер поднимает алерт `hypotheses-overdue` со списком ID и сроков (не `housekeeping`: тот на bash без доступа к webapp-алертам, а алерты собирает синк воркера) | `darkflow-run.sh` |
| пилот | ✅ pageradar | H-044 (выкачена 14.10, замер 29.10 не набрал минимум) записана как `measuring until 2026-10-28` → сразу просрочена, вердикт за `analytics-review` | pageradar `docs/state/hypotheses.md` |

**Готово:** ни одна гипотеза не висит в `testing`/`measuring` дольше срока незаметно — просроченные видны алертом в Web UI, а аудит-владелец выносит вердикт первым шагом прогона.

## Фаза 3 — независимая проверка (4.49)

**✅ Сделано 2026-11-29 (4.49.0; шаг 3.7 — в 4.50.0).**

| # | Шаг | Как сделано | Файлы |
|---|---|---|---|
| 3.1 | ✅ `fix-issues` в `pr` не мержит | Останавливается на «PR открыт, CI зелёный», ставит новый статус `in-review`, критерии приёмки копирует в описание PR | `fix-issues.md`, `task-status.ts`, UI-карточка «In review» |
| 3.2 | ✅ Красные lint/test/build — до 3 попыток | Чинит сам, не отключая проверки; `needs-human` только после 3-й | `fix-issues.md` |
| 3.3 | ✅ Миграция `Issue.verifyFails` | `fixAttempts` и `hypothesis` не заводились: попытки живут внутри одного прогона, связь с гипотезой — строка `Based on:` в теле | `schema.prisma`, `df task set-verify-fails` |
| 3.4 | ✅ `verify-task.md` | Промпт ревьюера: только вердикт JSON, ничего не менять; «запретная зона» = изменение поведения денег/доступа/данных, чтение — нет | `templates/.claude/commands/darkflow/verify-task.md` |
| 3.5 | ✅ В каталоге | core, `*/15 * * * *`, модель `gpt-6.2-sol` | `routines.ts` |
| 3.6 | ✅ Воркер ведёт проверку сам | Берёт старейшую `in-review`, PR из `Landed:`, одноразовый worktree ветки PR, Codex (`workspace-write` только внутри worktree, high), фолбэк Claude Opus без Edit/Write/push/gh/df. pass → `gh pr merge` + close (multi-run с оставшимися шагами → `approved`); pass + запретная зона → `needs-human`; fail → `approved` на ту же ветку, 2-й подряд → `needs-human`. Нет вердикта → не мержит | `darkflow-run.sh` (`verify_task`) |
| 3.7 | ✅ Проверка по живому сайту (4.50.0) | С staging — ревьюер проверяет URL-критерии там до merge. Без staging — складывает их в `post_deploy`; воркер после merge ставит их в очередь `.darkflow.d/state/post-deploy.jsonl` и через 20 мин (фиксированная задержка на деплой) Codex проверяет живой сайт. Fail → `gh pr revert` + merge revert-PR, задача обратно в `approved`; revert не прошёл → `needs-human`, critical. Оплату не трогает. Проверено на pageradar.app: выполнимый критерий pass, невыполнимый fail с доказательством | `darkflow-run.sh` (`post_deploy_checks`) |

Проверено: тот же вызов Codex, что в воркере, на реальном коммите pageradar `f8e903d` — выполнимые критерии → `pass` (сам запустил `bash -n`, подменил ответы Polar), невыполнимый («в EUR») → `fail` с причиной. Первая версия промпта считала чтение биллинга запретной зоной — уточнено, повторный прогон: `touches_forbidden: false`.

**Готово:** задачу закрывает не тот прогон, который её делал — закрывает воркер по вердикту другого движка.

## Фаза 4 — политика автоодобрения (4.50)

**✅ Сделано 2026-11-29 (4.50.0).**

| # | Шаг | Как сделано | Файлы |
|---|---|---|---|
| 4.1 | ✅ `auto-approve.md` — правила вместо категорий | Шесть правил, таблица «где проверяется», allowlist (инцидент, security, deps, индекс, откат, урезание рекламы), раздел «Деньги» с лимитами | `templates/docs/auto-approve.md` |
| 4.2 | ✅ Миграция | `Issue.autoApproved`, `Project.autoApproveWeekly` (старт 5, поле в настройках). Вместо общего `policy Json` — одна колонка: остальные числа пока константы в командах | `schema.prisma`, `ProjectSettingsForm.tsx` |
| 4.3 | ✅ Недельный лимит в API | `POST /api/tasks`: сверх лимита → `proposed` + `downgraded`, `df` пишет причину в stderr; `critical` не считается; задачи из почты (`mailbox`, `user-feedback`) никогда не `approved` | `api/tasks/route.ts`, `df` |
| 4.4 | ✅ Запретные пути | Установщик кладёт общий `.darkflow.d/forbidden-paths` (не перезаписывает); для pageradar составлен по коду: Polar/биллинг, auth, миграции и схема, privacy/terms, Resend, правила системы — 99 из 574 файлов | `install.sh`, pageradar |
| 4.5 | ✅ Проверка перед merge | `verify-task` до запуска движка сверяет `gh pr diff --name-only` со списком → `needs-human`; второй слой — `touches_forbidden` от ревьюера | `darkflow-run.sh` (`forbidden_hits`) |
| 4.6 | ✅ `ads-review` применяет сам | Только снижающее расход: пауза кампании $100 без конверсий, пауза ключей/групп, минус-слова, бюджет до $15/день; рост — `proposed`; нет записи → одна `needs-human` со списком | `ads-review.md` |
| 4.7 | ✅ Почта без прав | Письма забирает и отправляет воркер (`mailbox_ingest` / `mailbox_send_approved`), текст ответа — дословно из `Reply:` / `Reply draft:`. Агент запускается только на нетриажированные письма, без `bypassPermissions`: Read/Grep/Glob + `df task list/view/comment/create/set-action/set-priority/needs-human` | `darkflow-run.sh`, `mailbox-check.md` |
| 4.8 | ✅ Платные каталоги | ≤ $50, ранжирование DR → тип ссылки → трафик/$, одна `proposed`-задача, оплата → `spend.csv` | `submit-to-directories.md` |
| 4.9 | ✅ Продление доменов | Проба доступности раз в день читает RDAP; ≤ 30 дней → `needs-human` high, ≤ 7 → critical; одна открытая задача на проект. Пойман до запуска: RDAP отдаёт дробные секунды, без нормализации получилась бы ложная тревога «истёк» | `darkflow-run.sh` (`domain_expiry_check`), `df task set-priority` |
| + | ✅ Аудиты ставят `approved` | `analytics-review` и `seo-check` подают шаги гипотез `approved`, если проходят правила | команды |
| + | ✅ Установщик | Глобальный воркер пишется через temp + `mv`: перезапись `darkflow-run.sh` на месте могла сломать работающий воркер посреди тика | `install.sh` (`gb_fetch`) |

**Готово:** улучшение по гипотезе доходит до прода без клика человека — фильтры: недельный лимит, запретные пути, ревьюер, живая проверка с откатом.

## Фаза 5 — планировщик, сводка, пауза, retro (4.51)

**✅ Сделано 2026-11-29 (4.51.0).**

| # | Шаг | Как сделано | Файлы |
|---|---|---|---|
| 5.1 | ✅ Глобальная пауза | `Settings.paused/pausedAt`, `POST /api/settings/pause`; отдаётся воркеру в `by-repo` как `globalPaused`; на паузе воркер не запускает агентов и не мержит (verify-task — тоже рутина), проба доступности пишет метрики без эскалации, домены не заводят задач | `schema.prisma`, `api/settings/pause`, `darkflow-run.sh` |
| 5.2 | ✅ Кнопки | «⏸ Pause all» в шапке (с подтверждением); пауза проекта и рутины уже были | `GlobalPauseButton.tsx` |
| 5.3 | ✅ `plan-hypotheses` (пн 12:00, модуль analytics) | Итог прошлой недели → стоп-кран (прибыль падает 2 недели → одна critical `needs-human` и ничего нового) → узкое место → ≤ 3 кандидата из 4 источников, только ранжирует; лимит 3 в работе (низ воронки — 1); задачи `approved` по правилам | `plan-hypotheses.md`, `routines.ts` |
| 5.4 | ✅ Файл идей | `docs/state/product/ideas.md` — «Owner» вне очереди + «From retro»; установщик создаёт, если нет | шаблон, `install.sh` |
| 5.5 | ✅ Сводка `/summary` | Из БД без агента: пауза, «лимит подписки исчерпан» (по выводу рутин за 24 ч), critical-задачи наверху (инциденты, домены ≤ 7 дней), по проектам — прибыль, выкачено за 24 ч, in-review / approved / proposed / needs-human, ошибки, токены, алерты (просроченные гипотезы и т. п.) | `app/summary/page.tsx` |
| 5.6 | ✅ `retro` (вс 18:00, core) | Метрики цикла (вердикты, стоимость выкаченной задачи, доля fail ревью, эскалации, откаты), повторы, ≤ 3 `proposed`-правки со ссылками на случаи, проверка эффекта принятых, **один** параметр из `docs/state/tuning.md` в границах с автооткатом, кандидаты в `ideas.md` | `retro.md`, шаблон `tuning.md` |
| 5.7 | ✅ Переопределения | `.darkflow.d/overrides.md` — создаётся один раз, апдейты не трогают; `claude.md` говорит, что он и `tuning.md` главнее дефолтов | `install.sh` |
| + | ✅ Данные для планировщика и retro | `df profit [--days N]` (снапшот на день), `df runs all` теперь со стоимостью | `api/projects/profit`, `routine-logs`, `df` |

Проверено: временный инстанс — `/summary` 200 с pageradar и secscanner, `df profit` отдаёт историю, пауза включается/выключается, неверный ввод отклоняется; ветка паузы воркера на тестовом конфиге не запускает рутины.

**Готово, когда:** неделя работы pageradar без единого действия человека, сводка обновляется каждый день — это уже наблюдение, а не код (см. «После фаз»).

## После фаз

- [ ] П2: замерить расход лимита Codex Plus по первым 10–20 проверкам.
- [ ] Через 8 недель после включения автоодобрения — критерий успеха (прибыль не ниже, < 1 ч/нед владельца, ≥ 1 `confirmed`).
- [ ] Перенос воркера на сервер — отдельным шагом после наблюдения.

## Риски, которые стоит держать в голове

- Фаза 4 включает автономию: не начинать, пока фаза 3 не отработала минимум неделю на пилоте.
- `verify-task` — новая точка отказа: при недоступности Codex и Claude merge стоит, задачи копятся. Сводка должна это показывать.
- Статус `in-review` (3.1) затрагивает фильтры UI и `housekeeping` (возврат зависших) — проверить, что он не считается «зависшим `in-progress`».
