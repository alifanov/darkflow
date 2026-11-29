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

| # | Шаг | Файлы |
|---|---|---|
| 1.1 | Миграция `AnalyticsSnapshot`: `directoriesSpend7d`, `subscriptionsCost7d`, `costUsd7d` (справочно), `profit7d`, `guard Json?` (ошибки, uptime, возвраты) | `webapp/prisma/schema.prisma` + migration |
| 1.2 | Хук выручки обязательный: нет хука → `ProjectAlert` «нет выручки», снапшот без `profit7d` | `analytics-review.md` |
| 1.3 | Расчёт `profit7d = revenue7d − adsSpend7d − directoriesSpend7d − subscriptionsCost7d` в API ingest (не в агенте) | `webapp/src/app/api/ingest/…` |
| 1.4 | Колонка «Прибыль 7д» в списке проектов и на странице аналитики | `webapp/src/app/page.tsx`, `analytics/` |
| 1.5 | `state/product/metrics.md` в шаблоне: список сторожевых метрик проекта | `templates/docs/state/product/` |

**Готово:** прибыль за 7 дней видна в Web UI по каждому проекту.

## Фаза 2 — замыкание гипотезы (4.48)

| # | Шаг | Файлы |
|---|---|---|
| 2.1 | Шаблон гипотезы: поля `Metric`, `Baseline`, `Verdict due`, `Rollback`, `Money spent`, `Owner audit`, `Source`; статус `measuring` | `templates/docs/state/hypotheses.md` |
| 2.2 | Описать жизненный цикл и правило «вердикт в день срока; минимум данных не набран → продление 1 раз → `abandoned`; `refuted` → задача на revert» | `templates/docs/agent-workflow.md` |
| 2.3 | Общий шаг «Вердикты» в начале прогона: прочитать свои гипотезы с истёкшим `Verdict due`, сравнить с `Baseline`, перенести в Closed | `analytics-review.md`, `seo-check.md`, `ads-review.md` |
| 2.4 | Ранний сигнал SEO 7–10 дней по индексации и кликам | `seo-check.md` |
| 2.5 | A/B для верха воронки: флаг с разбивкой по `visitorId` + свойство `variant` в событиях; шаблон-сниппет и инструкция, как агент его ставит и удаляет | `templates/docs/` (новый `ab-test.md`), `analytics-review.md` |
| 2.6 | Порог «3 прогона / 2 источника» только для дорогих действий, дешёвое — с первого наблюдения | все аудиты, где порог упомянут |
| 2.7 | Правило «один `measuring` на поверхность воронки» | `analytics-review.md` |

**Готово:** ни одна гипотеза не висит в `testing`/`measuring` дольше срока (проверка — `housekeeping` считает просроченные и пишет в сводку).

## Фаза 3 — независимая проверка (4.49)

| # | Шаг | Файлы |
|---|---|---|
| 3.1 | `fix-issues` в режиме `pr`: останавливается на «PR открыт, CI зелёный», не мержит, не закрывает; статус задачи → `in-review` (новый) или комментарий-маркер | `fix-issues.md` (строки ~161–196) |
| 3.2 | Локальные lint/test/build: до 3 попыток починки, потом `needs-human` (Л7) | `fix-issues.md` |
| 3.3 | Миграция `Issue`: `fixAttempts Int @default(0)`, `verifyFails Int @default(0)`, `hypothesis String?` | `schema.prisma` |
| 3.4 | Новая команда `verify-task`: вход — diff PR + `## Acceptance criteria`; read-only; запускает команды/URL из критериев; выход — JSON `{verdict, reasons, touchesForbidden}` | `templates/.claude/commands/darkflow/verify-task.md` |
| 3.5 | Рутина в каталоге: engine `codex`, фолбэк Claude Opus при недоступности/лимите | `webapp/src/lib/routines.ts` |
| 3.6 | Воркер: после `verify-task` pass → merge (`gh pr merge`) и `closed`; fail → комментарий, `approved`, `verifyFails++`; 2 подряд → `needs-human`. Без `check_verifier()` merge не делается | `darkflow-run.sh` |
| 3.7 | Вторая точка проверки: staging до прода, нет staging → живой сайт после выката, провал → revert; платёжные сценарии — человеку | `verify-task.md`, `darkflow-run.sh` |

**Готово:** задачу закрывает не тот прогон, который её делал (видно в `RoutineLog`: closer ≠ executor).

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
