# План: модель данных под автономный цикл

Разбор 2026-12-07. Цикл `гипотеза → задача → PR → проверка → выкатка → замер → вердикт → правка правил`
хранится в БД только серединой (`Task`, до 4.66 — `Issue`). Остальное — markdown, текст логов, комментарии, `jsonl`
на диске воркера; связи восстанавливаются регэкспами (`retro/page.tsx`: `": pass"`, `"Откатить #"`,
`Based on: H-\d+`, `"exit:"`). Цель — цикл считает себя сам из БД, без парсинга текста.

Решение владельца 2026-12-07: берём все пять пунктов разбора + удаление мёртвых таблиц.
Отменяет решение 2026-12-02 «гипотезы/tuning остаются markdown, UI читает JSON».
`hypotheses.md` в проектах удаляется (решение 2026-12-07): единственный источник — БД, агенты
читают через `df hyp`.

**Сущности и связи** (решение 2026-12-07):

```
 письмо ─┐
 логи  ──┼──→ Observation ── incident / defect: сразу ──→ Task
 метрики ┘    (key, streak)                               ▲
                   │ signal: 3 прогона подряд / 2 источника │ 1:N (шаги)
                   └──────────────→ Hypothesis ───────────┘
```

- Наблюдение ≠ гипотеза: наблюдение — факт («вижу X»), гипотеза — ставка с метрикой, окном и вердиктом.
- `Observation.tasks` (многие-ко-многим с 4.90.0, было `taskId?`) — инцидент/дефект; повтор того же `key` при
  открытой задаче только растит `streak`, когда все закрыты — регрессия, новая задача рядом со старыми.
- `Observation.hypothesisId?` — сигнал набрал порог; несколько наблюдений = доказательства одной гипотезы.
- `Task.hypothesisId?` — шаги гипотезы. Задача без обеих связей — ручная или правка правил от retro.

## Фаза 0 — `Issue` → `Task` (4.66) ✅

Миграция `20261207120000_rename_issue_to_task` — только `RENAME` таблицы, PK, FK и индексов (сгенерированная
Prisma удалила бы таблицу). Отрепетирована на копии боевой БД: 3730 строк на месте. `/api/issues/[id]/*` →
`/api/tasks/[ref]/*`: сегмент `[ref]` — номер (с `repoUrl`, для `df`) или `id` (для UI). Хостовая сборка
(`make web`, `web-screen`, `web-launchd`) теперь делает `prisma migrate deploy` перед `pnpm build`.

## Фаза A — история задачи, выкатка, связь запусков (4.67) ✅

Сделано 2026-12-07. Отличие от плана: вместо `RoutineLog.taskId` — `runId` в `RoutineLog` и в
`TaskEvent`: воркер выдаёт id каждому запуску, `df` шлёт его заголовком. Связь «запуск ↔ задачи»
получается для всех рутин (кто какие задачи создал и двигал), а не только для verify-task. Флаги
`verifyFails`/`disputed`/`autoApproved`/`heldReason` пока остаются — фаза D. Лента на странице задачи
строится из событий. Старые задачи событий не имеют — «Разбор цикла» за прошлые недели покажет нули.

Почти целиком на сервере: все смены статуса уже идут через 3 места (PATCH `/api/tasks/[n]`,
POST `/api/tasks`, `/api/tasks/[ref]/*`), воркер — только через `df`.

```prisma
model TaskEvent {
  id      String   @id @default(cuid())
  taskId  String
  task    Task     @relation(fields: [taskId], references: [id], onDelete: Cascade)
  kind    String   // status | verify-pass | verify-fail | merged | deploy-pass | deploy-fail | reverted | disputed | held
  from    String?  // status before (kind=status)
  to      String?  // status after
  actor   String   // owner | worker | routine:<name>
  note    String?  // reason, sha, PR URL
  at      DateTime @default(now())
  @@index([taskId, at])
  @@index([kind, at])
}
// Task: + prUrl String?  (вместо поиска «Landed:» в комментариях)
// RoutineLog: + runId String?, + outcome String?  // ok | fail | skipped
```

| # | Шаг | Файлы |
|---|---|---|
| A1 | Миграция (только ADD/CREATE) | `schema.prisma` |
| A2 | `lib/task-events.ts`: `transition(task, data, actor, note?)` — update + event в одной транзакции; все 3 точки входа через него | `api/tasks/**` |
| A3 | `actor`: UI → `owner`; `df` шлёт `DARKFLOW_ACTOR` (воркер ставит `worker`, запуск рутины — `routine:<name>`) | `df`, `darkflow-run.sh` |
| A4 | `df task set-status <n> <s> [--reason R]`, `df task event <n> <kind> [--note N]`, `df task set-pr <n> <url>` | `df`, API |
| A5 | Воркер пишет события: verify pass/fail, merged (sha), deploy pass/fail, reverted; `verify_task` берёт `prUrl` (фолбэк — «Landed:») | `darkflow-run.sh` |
| A6 | `fix-issues` ставит `df task set-pr` | `fix-issues.md` |
| A7 | `PENDING_LOGS` несут номер задачи/`outcome`; ingest пишет | `darkflow-run.sh`, `api/ingest` |
| A8 | «Разбор цикла» и «Автопилот» считают по событиям: без человека = нет событий `actor=owner` | `retro/page.tsx`, `autopilot/page.tsx` |

**Готово:** в `retro/page.tsx` нет ни одного `contains`/`startsWith` по тексту.

## Фаза B — наблюдения и гипотезы в БД (4.68) ✅

Сделано 2026-12-07. `Observation` + `ObservationSighting` + `Hypothesis`, `Task.hypothesisId`; `df obs seen|list|dismiss`,
`df hyp list|view|create|set`, `df task create --obs --hyp`. Порог считает сервер (`lib/streak.ts` + `streak.test.ts`).
Импорт `webapp/scripts/import-hypotheses.mjs` (идемпотентный): на копии боевой БД secscanner 11 гипотез + 9
`tracking` → наблюдения, pageradar 26 + 46, 5 задач привязано по `Based on:`. Алерт `hypotheses-overdue` считает
ingest из БД. Шаблоны: `agent-workflow.md` (разделы Observations / Hypotheses), `install.sh` (Observation → task),
owner-аудиты, `plan-hypotheses`, `retro`, `mailbox-check` — через `df obs`/`df hyp`; `hypotheses.md` удалён из
шаблонов. 4.69.0: явный шаг `df obs seen` во всех 12 аудитах (ключ, kind на находку), их проверки дублей по списку задач
заменены; отклонённая владельцем задача помечает свои наблюдения `dismissed` (иначе — регрессия и повтор).

```prisma
model Hypothesis {
  id         String    @id @default(cuid())
  projectId  String
  key        String    // H-044, sequential per project, never reused
  name       String?   // 2–4 words for the Week board
  bet        String
  stage      String    // testing | measuring | confirmed | refuted | abandoned
  until      DateTime? // testing/measuring deadline
  metric     String?
  baseline   String?
  method     String?
  surface    String?
  ownerAudit String?
  minData    String?
  rollback   String?
  before     String?
  after      String?
  moneySpent Float?
  source     String?
  evidence   String?   // log refs; the observations behind it link via Observation.hypothesisId
  createdAt  DateTime  @default(now())
  closedAt   DateTime?
  tasks      Task[]
  @@unique([projectId, key])
}
// Task: + hypothesisId String?

model Observation {
  id           String   @id @default(cuid())
  projectId    String
  key          String   // dedupe fingerprint: "signoz:POST /api/x 500", "mail:<thread>", "funnel:checkout-drop"
  kind         String   // incident | defect | signal
  source       String   // routine name or "mailbox"
  title        String
  firstSeen    DateTime @default(now())
  lastSeen     DateTime @default(now())
  status       String   @default("open") // open | promoted | dismissed
  taskId       String?
  hypothesisId String?
  @@unique([projectId, key])
}

// One sighting per run. The streak is computed on read: consecutive runs of the source routine
// (RoutineLog outcome ok|fail) that have a sighting — a clean run breaks it by itself.
// "2 sources" = distinct `source` among sightings of one run day. `note` keeps the number seen.
model ObservationSighting {
  id            String   @id @default(cuid())
  observationId String
  source        String   // routine name or "mailbox"
  runId         String?
  note          String?  // "checkout conversion 41% (−12%)", email Message-ID
  at            DateTime @default(now())
  @@index([observationId, at])
}
```

| # | Шаг |
|---|---|
**Решения владельца 2026-12-07:** порог — по таблице срабатываний (не счётчик); задачу по инциденту/дефекту заводит
агент по ответу сервера (`df task create --obs <key>`, тело пишет агент); жалобы из писем — наблюдения
(одинаковые склеиваются), письма «нужен ответ» остаются задачами `action:reply`; `docs/logs/` остаётся
журналом для людей, цикл на него не опирается.

| B0 | `/api/observations` + `df obs seen <key> --kind … --title …` (сервер считает streak и порог, отвечает «завести задачу / гипотезу / ждать»); стадия `tracking` уходит из гипотез в наблюдения |
| B1 | Миграция + `/api/hypotheses` (list/get/create/patch, `key` выдаёт сервер) |
| B2 | `df hyp list|view|create|set <key> --stage … --until …`, `df task create --hyp H-044` |
| B3 | Импорт: одноразовый скрипт `hypotheses.json` (+ markdown для полей, которых нет в JSON) → БД по каждому проекту |
| B4 | Шаблоны рутин (`analytics-review`, `seo-check`, `ads-review`, `plan-hypotheses`, `retro`) — через `df hyp`, не правят `hypotheses.md` |
| B5 | Алерт «просрочено» считает webapp из БД; awk в воркере удалить |
| B6 | «Неделя»/«Разбор цикла» читают БД; `readHypotheses` из `project-docs.ts` удалить |

## Фаза C — tuning в БД (4.70) ✅

Сделано 2026-12-07. `Project.tuning` (только отличия от дефолтов) + `TuningChange`; дефолты и границы —
`lib/tuning-params.ts`. `df tuning` / `df tuning set <param> <value> --why --watch`: границы и «одно изменение в
неделю» (для рутин, не для владельца) проверяет сервер. «Откатить» в UI сразу возвращает значение в БД
(`revertedAt`), задачи-отката больше нет. Порог наблюдений берётся из `obsRuns`. `by-repo` отдаёт `.tuning` в
config.json. Импорт `webapp/scripts/import-tuning.mjs` (pageradar: funnelWindowDays 28 + 1 изменение).
`tuning.md`/`tuning.json`, раздел «Snapshots for the Web UI» и `lib/project-docs.ts` удалены.

```prisma
// Project: + tuning Json?   // { "<param>": value } — только отличия от дефолтов
model TuningChange {
  id         String    @id @default(cuid())
  projectId  String
  param      String
  from       String
  to         String
  why        String
  watch      String?
  actor      String    // routine:retro | owner
  at         DateTime  @default(now())
  revertedAt DateTime?
}
```

Дефолты и границы — константа в `lib/tuning.ts` (одна на все проекты). Значения отдаются воркеру в
`by-repo` → `config.json .tuning`, как расписание. `df tuning set <param> <value> --why …` —
сервер проверяет границы и «один параметр в неделю». Откат владельцем — одна запись, без агента.
`tuning.md`/`tuning.json`, `tuning-revert`-задача и `readTuning` удаляются.

## Фаза D — удаление (4.71) — ⚠️ DROP, отдельное подтверждение

Часть 1 ✅ 2026-12-08, подтверждено владельцем: `SecurityStatus`, `ArchitectureStatus`, `Commit`, `WorkerStatus`
удалены (миграция `20261207200000_drop_dead_tables`). Бэкап перед удалением:
`~/.darkflow/backups/2026-12-08-phase-d-dropped-tables.sql.gz` (pg_dump, восстановление проверено). Поля `Task`
— часть 2, после недели работы фазы A.

- `SecurityStatus`, `ArchitectureStatus`, `Commit`, `WorkerStatus` — только пишутся, не читаются.
  Убрать запись в ingest/heartbeat и блоки в воркере (`security.json`, `architecture.json`, `git log`).
- `Task.verifyFails`, `disputed`, `heldReason`, `autoApproved` → вычисляются из `TaskEvent`
  (только после того, как фаза A проработала неделю и UI переведён).
- `Task.comments` (Json) → события `kind: "comment"` (решение владельца 2026-12-08: одна лента истории, не
  две). Перенос старых комментариев — миграцией, вместе с остальной частью 2.

## Сверка конфликтов модели (4.72, 2026-12-08)

Аудит схемы против живой БД и кода. Сделано:

- `Task.resolution` (done | rejected | duplicate): `closed` больше не значит «сделано». «Отгружено» на главной,
  неделе, ретро, «Автопилоте» и в активности считает только `done`. `df task close <n> --as duplicate`.
  Старые закрытые → `done` (отклонения до 4.67 неотличимы).
- `Project.obsTool/obsUrl` → `observabilityTool/observabilityUrl` (RENAME): «obs» читалось как Observation.
- Повторное наблюдение после закрытой задачи пишет на старую задачу событие `regressed` (связь не теряется).
- `priority` проверяется API (critical|high|medium|low); единственное `p2` → `medium`.
- `Hypothesis.minData` / `source` удалены в 4.74 как «пустые» — **ошибка**: пусты они были потому, что импорт
  markdown их не переносил, а формат гипотезы (agent-workflow, plan-hypotheses) их требует. Возвращены в 4.75
  (решение владельца), заполнены из notes. Итог по п.4: `minData` — собственная планка ставки, tuning `minData*` —
  значения по умолчанию, когда её нет. Урок: «колонка пуста» ≠ «поле не нужно» — сначала проверить шаблоны.
  `Task.url` оставлен (архив ссылок, решение владельца).
- `RoutineLog` — хранение 90 дней (4.74, решение владельца): раз в неделю heartbeat удаляет старые запуски, кроме
  последних 10 каждой рутины и тех, на которые ссылаются `TaskEvent`/`ObservationSighting`. Бэкап всей таблицы до
  первой чистки: `~/.darkflow/backups/2026-12-08-routinelog-full.sql.gz` (восстановление проверено, 152 150 строк).
- Отложено в часть 2 фазы D: счётчики Task из событий, `comments` → события.
