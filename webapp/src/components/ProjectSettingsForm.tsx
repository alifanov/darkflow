"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { DeleteProjectButton } from "@/components/DeleteProjectButton";

// Stored value = the English name routines read; label + flag are for the chips only.
const LANGUAGES: [string, string, string][] = [
  ["Russian", "🇷🇺", "Русский"],
  ["English", "🇬🇧", "English"],
  ["Spanish", "🇪🇸", "Español"],
  ["German", "🇩🇪", "Deutsch"],
  ["French", "🇫🇷", "Français"],
  ["Portuguese", "🇵🇹", "Português"],
  ["Italian", "🇮🇹", "Italiano"],
  ["Dutch", "🇳🇱", "Nederlands"],
  ["Polish", "🇵🇱", "Polski"],
  ["Ukrainian", "🇺🇦", "Українська"],
  ["Turkish", "🇹🇷", "Türkçe"],
  ["Chinese", "🇨🇳", "中文"],
  ["Japanese", "🇯🇵", "日本語"],
  ["Korean", "🇰🇷", "한국어"],
];
const PRIORITIES: [string, string, string][] = [
  ["critical", "крит.", "var(--red)"],
  ["high", "высокого", "var(--yellow)"],
  ["medium", "среднего", "var(--accent)"],
  ["low", "любого", "var(--muted)"],
];

interface Props {
  projectId: string;
  initialValues: {
    name: string;
    active: boolean;
    slug: string | null;
    domain: string | null;
    stagingUrl: string | null;
    localPath: string | null;
    branch: string;
    language: string;
    mergeStrategy: string;
    minPriority: string;
    maxConcurrent: number;
    fixedCostsMonthly: number | null;
    revenueManualMonthly: number | null;
    observabilityTool: string | null;
    observabilityUrl: string | null;
    settingsUpdatedAt: Date | null;
    adsEnabled: boolean;
    adsModules: { on: string[]; off: string[] };
    routineCount: number;
    constraints: string;
    lastSnapshot: { revenue7d: number | null; capturedAt: Date } | null;
    lastObsCheck: { timestamp: Date; summary: string } | null;
  };
}

const FIELD = "w-full rounded-lg px-3 py-2 font-mono text-sm";
const FIELD_STYLE = { background: "var(--bg)", border: "1px solid var(--border)", color: "var(--text)" };
const when = (d: Date | string) =>
  new Date(d).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function Card({ title, danger, children }: { title: string; danger?: boolean; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl p-5" style={{ background: "var(--surface)" }}>
      <h2 className="text-lg font-bold" style={{ color: danger ? "var(--red)" : "var(--text)" }}>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Row({ label, id, children }: { label: string; id?: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_1fr] items-center gap-3">
      <label htmlFor={id} className="text-sm" style={{ color: "#c9d0da" }}>
        {label}
      </label>
      {children}
    </div>
  );
}

const Lbl = ({ children }: { children: React.ReactNode }) => (
  <span className="text-sm font-medium" style={{ color: "#c9d0da" }}>
    {children}
  </span>
);
const Hint = ({ children }: { children: React.ReactNode }) => (
  <span className="text-[13px]" style={{ color: "var(--muted)" }}>
    {children}
  </span>
);

function Seg<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: [T, React.ReactNode][] }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1 self-start rounded-xl p-1" style={{ background: "var(--bg)" }}>
      {options.map(([v, node]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className="flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm"
          style={{ background: value === v ? "var(--surface-2)" : "transparent", color: value === v ? "var(--text)" : "var(--muted)" }}
        >
          {node}
        </button>
      ))}
    </div>
  );
}

const Check = ({ color = "var(--green)" }: { color?: string }) => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round" aria-hidden="true">
    <path d="M5 12l5 5 9-10" />
  </svg>
);

// Project settings as the board's cards; one «Сохранить» writes the project row, the constraints
// file and (when the ads checkbox changed) the ads-review routine.
export function ProjectSettingsForm({ projectId, initialValues: iv }: Props) {
  const router = useRouter();
  const [v, setV] = useState({
    name: iv.name,
    slug: iv.slug ?? "",
    domain: iv.domain ?? "",
    stagingUrl: iv.stagingUrl ?? "",
    localPath: iv.localPath ?? "",
    branch: iv.branch,
    language: iv.language,
    mergeStrategy: iv.mergeStrategy,
    minPriority: PRIORITIES.some(([p]) => p === iv.minPriority) ? iv.minPriority : "medium",
    maxConcurrent: String(iv.maxConcurrent),
    fixedCostsMonthly: iv.fixedCostsMonthly != null ? String(iv.fixedCostsMonthly) : "",
    revenueManual: iv.revenueManualMonthly != null,
    revenueManualMonthly: iv.revenueManualMonthly != null ? String(iv.revenueManualMonthly) : "",
    observabilityTool: iv.observabilityTool ?? "",
    observabilityUrl: iv.observabilityUrl ?? "",
    ads: iv.adsEnabled,
    constraints: iv.constraints,
  });
  const set =
    <K extends keyof typeof v>(k: K) =>
    (x: (typeof v)[K]) =>
      setV((s) => ({ ...s, [k]: x }));
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [err, setErr] = useState("");
  const [obsQueued, setObsQueued] = useState(false);

  const patch = (body: object) =>
    fetch(`/api/projects/${projectId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

  async function save() {
    setStatus("saving");
    setErr("");
    try {
      const r = await patch({
        name: v.name,
        slug: v.slug || null,
        domain: v.domain || null,
        stagingUrl: v.stagingUrl || null,
        localPath: v.localPath || null,
        branch: v.branch,
        language: v.language,
        mergeStrategy: v.mergeStrategy,
        minPriority: v.minPriority,
        maxConcurrent: parseInt(v.maxConcurrent, 10) || 3,
        fixedCostsMonthly: v.fixedCostsMonthly.trim() === "" ? null : Number(v.fixedCostsMonthly),
        revenueManualMonthly: v.revenueManual && v.revenueManualMonthly.trim() !== "" ? Number(v.revenueManualMonthly) : null,
        observabilityTool: v.observabilityTool || null,
        observabilityUrl: v.observabilityUrl || null,
        ...(v.ads !== iv.adsEnabled && {
          modules: v.ads ? iv.adsModules.on : iv.adsModules.off,
          routines: [{ name: "ads-review", enabled: v.ads }],
        }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Не сохранилось");
      if (v.constraints !== iv.constraints && v.localPath.trim()) {
        const c = await fetch(`/api/projects/${projectId}/constraints`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ constraints: v.constraints }),
        });
        if (!c.ok) throw new Error("Правила не записались");
      }
      setStatus("saved");
      router.refresh();
    } catch (e) {
      setStatus("error");
      setErr(e instanceof Error ? e.message : "Не сохранилось");
    }
  }

  async function pause() {
    const r = await patch({ active: !iv.active });
    if (r.ok) router.refresh();
  }

  async function checkNow() {
    const r = await patch({ routines: [{ name: "observability-check", runNow: true }] });
    if (r.ok) setObsQueued(true);
  }

  const langs = LANGUAGES.some(([x]) => x === v.language)
    ? LANGUAGES
    : [[v.language, "🏳️", v.language] as [string, string, string], ...LANGUAGES];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-end gap-3">
        {status === "saving" && <Hint>Сохраняю…</Hint>}
        {status === "saved" && (
          <span className="text-sm" style={{ color: "var(--green)" }}>
            Сохранено
          </span>
        )}
        {status === "error" && (
          <span className="text-sm" style={{ color: "var(--red)" }}>
            {err}
          </span>
        )}
        <button
          type="button"
          onClick={save}
          disabled={status === "saving"}
          aria-busy={status === "saving"}
          className="flex cursor-pointer items-center gap-2 rounded-[9px] px-4 py-2 text-[15px] font-semibold disabled:opacity-50"
          style={{ background: "var(--accent)", color: "#0e2a2e" }}
        >
          <Check color="currentColor" />
          Сохранить
        </button>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Card title="Проект">
            <Row label="Домен" id="s-domain">
              <input id="s-domain" className={FIELD} style={FIELD_STYLE} value={v.domain} onChange={(e) => set("domain")(e.target.value)} placeholder="app.example.com" />
            </Row>
            <Row label="Ветка" id="s-branch">
              <input id="s-branch" className={FIELD} style={FIELD_STYLE} value={v.branch} onChange={(e) => set("branch")(e.target.value)} />
            </Row>
            <Row label="Папка" id="s-path">
              <input id="s-path" className={FIELD} style={FIELD_STYLE} value={v.localPath} onChange={(e) => set("localPath")(e.target.value)} placeholder="/Users/you/code/app" />
            </Row>
            <details>
              <summary className="cursor-pointer text-sm" style={{ color: "var(--muted)" }}>
                Ещё: название, slug, staging, параллельность
              </summary>
              <div className="mt-3 flex flex-col gap-3">
                <Row label="Название" id="s-name">
                  <input id="s-name" className={FIELD} style={FIELD_STYLE} value={v.name} onChange={(e) => set("name")(e.target.value)} />
                </Row>
                <Row label="Slug" id="s-slug">
                  <input id="s-slug" className={FIELD} style={FIELD_STYLE} value={v.slug} onChange={(e) => set("slug")(e.target.value)} />
                </Row>
                <Row label="Staging" id="s-stg">
                  <input id="s-stg" className={FIELD} style={FIELD_STYLE} value={v.stagingUrl} onChange={(e) => set("stagingUrl")(e.target.value)} placeholder="https://staging…" />
                </Row>
                <Row label="Рутин сразу" id="s-conc">
                  <input
                    id="s-conc"
                    type="number"
                    min={1}
                    max={10}
                    className={`${FIELD} max-w-[90px]`}
                    style={FIELD_STYLE}
                    value={v.maxConcurrent}
                    onChange={(e) => set("maxConcurrent")(e.target.value)}
                  />
                </Row>
              </div>
            </details>
          </Card>

          <Card title="Деньги">
            <div className="flex flex-col gap-2">
              <Lbl>Откуда брать выручку</Lbl>
              <Seg
                label="Источник выручки"
                value={v.revenueManual ? "manual" : "polar"}
                onChange={(x) => set("revenueManual")(x === "manual")}
                options={[
                  ["polar", "Из Polar"],
                  ["manual", "Вручную"],
                ]}
              />
              {v.revenueManual ? (
                <span className="flex items-center gap-2 text-sm" style={{ color: "var(--muted)" }}>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    aria-label="Выручка, $ в месяц"
                    className={`${FIELD} max-w-[130px]`}
                    style={FIELD_STYLE}
                    value={v.revenueManualMonthly}
                    onChange={(e) => set("revenueManualMonthly")(e.target.value)}
                    placeholder="0"
                  />
                  $ / мес
                </span>
              ) : (
                iv.lastSnapshot && (
                  <span className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm" style={{ background: "#264034", color: "#d6f5e3" }}>
                    <Check />
                    {iv.lastSnapshot.revenue7d == null ? "Polar не отдал выручку" : `Polar подключён · за 7 дней $${iv.lastSnapshot.revenue7d.toFixed(0)}`}
                  </span>
                )
              )}
              <Hint>Или одно, или другое — не складываются.</Hint>
            </div>
            <div className="flex flex-col gap-2">
              <Lbl>Маркетинг</Lbl>
              <label className="flex cursor-pointer items-center gap-2.5">
                <input type="checkbox" checked={v.ads} onChange={(e) => set("ads")(e.target.checked)} className="h-[18px] w-[18px] accent-[#6fd0dc]" />
                Есть Google Реклама — подтягивать расходы
              </label>
              <span className="flex items-center gap-3 text-sm" style={{ color: "#c9d0da" }}>
                <label htmlFor="s-fixed">Постоянные расходы, $/мес</label>
                <input
                  id="s-fixed"
                  type="number"
                  min={0}
                  step="0.01"
                  className={`${FIELD} max-w-[110px]`}
                  style={FIELD_STYLE}
                  value={v.fixedCostsMonthly}
                  onChange={(e) => set("fixedCostsMonthly")(e.target.value)}
                  placeholder="0"
                />
              </span>
              <Hint>Прибыль = выручка − реклама − постоянные. Подписка на агентов не входит.</Hint>
            </div>
          </Card>

          <Card title="Правила для агентов">
            <Hint>Чего агентам нельзя делать в этом проекте. Находки, которые нарушают правило, не заводятся.</Hint>
            <textarea
              aria-label="Правила для агентов"
              rows={5}
              disabled={!v.localPath.trim()}
              className="rounded-lg p-3 text-sm"
              style={{ ...FIELD_STYLE, resize: "vertical" }}
              value={v.constraints}
              onChange={(e) => set("constraints")(e.target.value)}
              placeholder={v.localPath.trim() ? "Например: не трогать тексты на странице цен" : "Сначала укажи папку проекта"}
            />
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <Card title="Как агенты работают">
            <div className="flex flex-col gap-2">
              <Lbl>Как попадает в код</Lbl>
              <Seg
                label="Мерж"
                value={v.mergeStrategy}
                onChange={set("mergeStrategy")}
                options={[
                  ["pr", "Через PR и ревью"],
                  ["direct", `Сразу в ${v.branch || "main"}`],
                ]}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Lbl>Заводить задачи от</Lbl>
              <Seg
                label="Минимальный приоритет"
                value={v.minPriority}
                onChange={set("minPriority")}
                options={PRIORITIES.map(([p, label, color]) => [
                  p,
                  <>
                    <span className="h-2 w-2 rounded-full" style={{ background: color }} />
                    {label}
                  </>,
                ])}
              />
              <Hint>Мелочь ниже порога остаётся в логе запуска.</Hint>
            </div>
            <div className="flex flex-col gap-2">
              <Lbl>Язык задач и комментариев</Lbl>
              <div role="radiogroup" aria-label="Язык" className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {langs.map(([val, flag, label]) => (
                  <button
                    key={val}
                    type="button"
                    role="radio"
                    aria-checked={v.language === val}
                    onClick={() => set("language")(val)}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm"
                    style={{
                      background: v.language === val ? "#1f3a3e" : "var(--bg)",
                      border: `1px solid ${v.language === val ? "var(--accent)" : "transparent"}`,
                      color: v.language === val ? "var(--text)" : "#c9d0da",
                    }}
                  >
                    <span aria-hidden="true">{flag}</span>
                    {label}
                  </button>
                ))}
              </div>
              <Hint>Сам продукт всегда на английском.</Hint>
            </div>
          </Card>

          <Card title="Мониторинг ошибок">
            <Hint>Раз в день рутина observability-check смотрит сюда: ошибки, медленные запросы, нагрузку. Что найдёт — заведёт задачей.</Hint>
            <Row label="Сервис" id="s-obs-tool">
              <select
                id="s-obs-tool"
                className={`${FIELD} max-w-[180px] cursor-pointer`}
                style={FIELD_STYLE}
                value={v.observabilityTool}
                onChange={(e) => set("observabilityTool")(e.target.value)}
              >
                <option value="SigNoz">SigNoz</option>
                <option value="Datadog">Datadog</option>
                <option value="Grafana">Grafana</option>
                <option value="">Нет</option>
              </select>
            </Row>
            <Row label="Адрес" id="s-obs-url">
              <input id="s-obs-url" className={FIELD} style={FIELD_STYLE} value={v.observabilityUrl} onChange={(e) => set("observabilityUrl")(e.target.value)} placeholder="https://…" />
            </Row>
            {v.observabilityTool && (
              <div className="flex flex-wrap items-center gap-2.5 text-sm">
                {iv.lastObsCheck ? (
                  <span className="flex flex-1 items-center gap-2" style={{ color: "#c9d0da" }}>
                    <Check />
                    Последняя проверка: {when(iv.lastObsCheck.timestamp)}
                  </span>
                ) : (
                  <span className="flex-1" style={{ color: "var(--muted)" }}>
                    Проверок ещё не было
                  </span>
                )}
                <button
                  type="button"
                  onClick={checkNow}
                  disabled={obsQueued}
                  className="cursor-pointer rounded-lg px-3 py-1.5 disabled:opacity-60"
                  style={{ border: "1px solid #535c69", color: "#dfe4ea" }}
                >
                  {obsQueued ? "В очереди" : "Проверить сейчас"}
                </button>
              </div>
            )}
          </Card>

          <Card title="Остановить или удалить" danger>
            <div className="grid grid-cols-[auto_1fr] items-start gap-x-4 gap-y-4">
              <button
                type="button"
                onClick={pause}
                className="cursor-pointer whitespace-nowrap rounded-lg px-3 py-2 text-sm"
                style={{ border: "1px solid #535c69", color: "#dfe4ea" }}
              >
                {iv.active ? "Поставить на паузу" : "Снять с паузы"}
              </button>
              <Hint>
                {iv.active
                  ? `Все ${iv.routineCount} рутин проекта перестанут запускаться. Задачи и история остаются, включить можно в любой момент.`
                  : "Проект на паузе: рутины не запускаются."}
              </Hint>
              <DeleteProjectButton projectId={projectId} projectName={iv.name} />
              <Hint>Удаляет проект из Dark Flow вместе с задачами и логами. Репозиторий и сайт не трогает. Отменить нельзя.</Hint>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
