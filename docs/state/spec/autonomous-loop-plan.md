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

**✅ Сделано 2026-11-29 (4.49.0)**, кроме 3.7 (проверка по живому сайту) — она вынесена отдельным шагом.

| # | Шаг | Как сделано | Файлы |
|---|---|---|---|
| 3.1 | ✅ `fix-issues` в `pr` не мержит | Останавливается на «PR открыт, CI зелёный», ставит новый статус `in-review`, критерии приёмки копирует в описание PR | `fix-issues.md`, `task-status.ts`, UI-карточка «In review» |
| 3.2 | ✅ Красные lint/test/build — до 3 попыток | Чинит сам, не отключая проверки; `needs-human` только после 3-й | `fix-issues.md` |
| 3.3 | ✅ Миграция `Issue.verifyFails` | `fixAttempts` и `hypothesis` не заводились: попытки живут внутри одного прогона, связь с гипотезой — строка `Based on:` в теле | `schema.prisma`, `df task set-verify-fails` |
| 3.4 | ✅ `verify-task.md` | Промпт ревьюера: только вердикт JSON, ничего не менять; «запретная зона» = изменение поведения денег/доступа/данных, чтение — нет | `templates/.claude/commands/darkflow/verify-task.md` |
| 3.5 | ✅ В каталоге | core, `*/15 * * * *`, модель `gpt-6.2-sol` | `routines.ts` |
| 3.6 | ✅ Воркер ведёт проверку сам | Берёт старейшую `in-review`, PR из `Landed:`, одноразовый worktree ветки PR, Codex (`workspace-write` только внутри worktree, high), фолбэк Claude Opus без Edit/Write/push/gh/df. pass → `gh pr merge` + close (multi-run с оставшимися шагами → `approved`); pass + запретная зона → `needs-human`; fail → `approved` на ту же ветку, 2-й подряд → `needs-human`. Нет вердикта → не мержит | `darkflow-run.sh` (`verify_task`) |
| 3.7 | ⏭ Проверка по живому сайту | Сейчас: ревьюер проверяет URL-критерии на staging, если он задан; без staging — по коду и складывает их в `post_deploy`, воркер пишет их в закрывающий комментарий. Автопроверка после выката + revert — следующий шаг (нужен сигнал «деплой завершён» от Coolify) | — |

Проверено: тот же вызов Codex, что в воркере, на реальном коммите pageradar `f8e903d` — выполнимые критерии → `pass` (сам запустил `bash -n`, подменил ответы Polar), невыполнимый («в EUR») → `fail` с причиной. Первая версия промпта считала чтение биллинга запретной зоной — уточнено, повторный прогон: `touches_forbidden: false`.

**Готово:** задачу закрывает не тот прогон, который её делал — закрывает воркер по вердикту другого движка.

## Фаза 4 — политика автоодобрения (4.50)

| # | Шаг | Файлы |
|---|---|---|
| 4.1 | Переписать `auto-approve.md`: из allowlist категорий в 6 правил из архитектуры | `templates/docs/auto-approve.md`, `docs/auto-approve.md` |
| 4.2 | Миграция: `Issue.autoApproved Boolean`, `Project.policy Json` (лимиты, пороги из таблицы «Настройки», разрешения на платежи) | `schema.prisma` |
| 4.3 | `POST /api/tasks` с `status=approved` и `autoApproved`: недельный лимит (5) исчерпан → понизить до `proposed` и вернуть причину | `webapp/src/app/api/tasks/` |
| 4.4 | Запретные зоны: при установке агент составляет `.darkflow.d/forbidden-paths` (биллинг, auth, миграции, юр. тексты), владелец просматривает один раз | `install.sh`, `checklist.yml` |
| 4.5 | Воркер перед merge: `git diff --name-only` ∩ forbidden-paths → не мержить, `needs-human`; плюс `touchesForbidden` из `verify-task` | `darkflow-run.sh` |
| 4.6 | `ads-review`: шаг применения (остановить/урезать через Google Ads MCP), лимиты $15/день и $100 без конверсий; рост бюджета → `proposed` | `ads-review.md` |
| 4.7 | `mailbox-check` без прав на код: забор/отправка писем скриптом воркера, агент только `df` (задачи + черновик комментарием); `permissionMode` не `bypassPermissions` | `mailbox-check.md`, `templates/darkflow/mailbox/`, `routines.ts` |
| 4.8 | `submit-to-directories`: оценка по DR/типу ссылки/трафику, потолок $50, предложение задачей | `submit-to-directories.md` |
| 4.9 | Продление доменов: `uptime-check` читает срок через RDAP; ≤30 дней → задача `high`, ≤7 → `critical` (идемпотентно, без дублей) | `uptime-check.md` или bash-проба в `darkflow-run.sh` |

**Готово:** улучшение по гипотезе доходит до прода без клика человека.

## Фаза 5 — планировщик, сводка, пауза, retro (4.51)

| # | Шаг | Файлы |
|---|---|---|
| 5.1 | Глобальная пауза: `Settings.paused Boolean`; воркер читает перед каждым тиком; на паузе — без агентов и merge, пробы работают без задач | `schema.prisma`, `darkflow-run.sh`, `webapp/src/app/api/settings/` |
| 5.2 | Кнопки паузы: рутина / проект / всё | Web UI (страница проекта + шапка) |
| 5.3 | `plan-hypotheses` (раз в неделю): итог прошлой недели → узкое место → до 3 кандидатов, ранжирует, не придумывает; стоп-кран при падении прибыли 2 недели подряд | новая `plan-hypotheses.md`, `routines.ts` |
| 5.4 | Файл идей владельца как источник кандидатов вне очереди | `templates/docs/state/product/ideas.md` |
| 5.5 | Страница «Сводка» без агента, из БД: выкачено, вердикты, очереди, расходы, `needs-human`, домены, «лимит подписки исчерпан» | `webapp/src/app/summary/` (новая) |
| 5.6 | `retro` (раз в неделю): метрики цикла из `RoutineLog` и задач, до 3 правок `proposed`, 1 настроечный параметр в границах с автооткатом, новые кандидаты в гипотезы | новая `retro.md`, `routines.ts` |
| 5.7 | Файл переопределений проекта, который self-update не затирает | `install.sh` (`.darkflow.d/overrides.md`) |

**Готово:** неделя работы пилотного проекта без единого действия человека, сводка обновляется ежедневно.

## После фаз

- [ ] П2: замерить расход лимита Codex Plus по первым 10–20 проверкам.
- [ ] Через 8 недель после включения автоодобрения — критерий успеха (прибыль не ниже, < 1 ч/нед владельца, ≥ 1 `confirmed`).
- [ ] Перенос воркера на сервер — отдельным шагом после наблюдения.

## Риски, которые стоит держать в голове

- Фаза 4 включает автономию: не начинать, пока фаза 3 не отработала минимум неделю на пилоте.
- `verify-task` — новая точка отказа: при недоступности Codex и Claude merge стоит, задачи копятся. Сводка должна это показывать.
- Статус `in-review` (3.1) затрагивает фильтры UI и `housekeeping` (возврат зависших) — проверить, что он не считается «зависшим `in-progress`».
