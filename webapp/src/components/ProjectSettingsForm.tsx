"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

// Slider index → priority word. Left = most important (critical), right = least (low).
const PRIORITY_LEVELS = ["critical", "high", "medium", "low"];

// Stored value = the English name routines read; label + flag are for the chips only.
const LANGUAGES: [string, string, string][] = [
  ["English", "🇬🇧", "English"],
  ["Russian", "🇷🇺", "Русский"],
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
const PRIORITY_RU: Record<string, string> = { critical: "критично", high: "высокий", medium: "средний", low: "низкий" };

interface ProjectSettingsFormProps {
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
    autoApproveWeekly: number;
    obsTool: string | null;
    obsUrl: string | null;
    settingsUpdatedAt: Date | null;
  };
}

function InputField({
  label,
  value,
  onChange,
  placeholder,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-medium uppercase tracking-wider" style={{ color: "var(--muted)" }}>
        {label}
      </label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="text-sm px-3 py-1.5 rounded font-mono"
        style={{
          background: "var(--surface)",
          border: "1px solid var(--border)",
          color: "var(--text)",
          outline: "none",
          width: "100%",
        }}
      />
      {hint && (
        <span className="text-xs" style={{ color: "var(--muted)" }}>{hint}</span>
      )}
    </div>
  );
}

export function ProjectSettingsForm({ projectId, initialValues }: ProjectSettingsFormProps) {
  const router = useRouter();

  const [name, setName] = useState(initialValues.name);
  const [active, setActive] = useState(initialValues.active);
  const [slug, setSlug] = useState(initialValues.slug ?? "");
  const [domain, setDomain] = useState(initialValues.domain ?? "");
  const [stagingUrl, setStagingUrl] = useState(initialValues.stagingUrl ?? "");
  const [localPath, setLocalPath] = useState(initialValues.localPath ?? "");
  const [branch, setBranch] = useState(initialValues.branch);
  const [language, setLanguage] = useState(initialValues.language);
  const [mergeStrategy, setMergeStrategy] = useState(initialValues.mergeStrategy);
  const [minPriority, setMinPriority] = useState(
    PRIORITY_LEVELS.includes(initialValues.minPriority) ? initialValues.minPriority : "medium",
  );
  const [maxConcurrent, setMaxConcurrent] = useState(String(initialValues.maxConcurrent));
  const [autoApproveWeekly, setAutoApproveWeekly] = useState(String(initialValues.autoApproveWeekly));
  const [fixedCostsMonthly, setFixedCostsMonthly] = useState(
    initialValues.fixedCostsMonthly != null ? String(initialValues.fixedCostsMonthly) : "",
  );
  const [revenueManual, setRevenueManual] = useState(initialValues.revenueManualMonthly != null);
  const [revenueManualMonthly, setRevenueManualMonthly] = useState(
    initialValues.revenueManualMonthly != null ? String(initialValues.revenueManualMonthly) : "",
  );
  const [obsTool, setObsTool] = useState(initialValues.obsTool ?? "");
  const [obsUrl, setObsUrl] = useState(initialValues.obsUrl ?? "");

  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const skipNextSave = useRef(true);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounced auto-save: fires shortly after any field changes, skipping the
  // initial mount so loading the form doesn't trigger a save.
  useEffect(() => {
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return;
    }
    const timer = setTimeout(async () => {
      setStatus("saving");
      setErrorMsg("");
      try {
        const res = await fetch(`/api/projects/${projectId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            active,
            slug: slug || null,
            domain: domain || null,
            stagingUrl: stagingUrl || null,
            localPath: localPath || null,
            branch,
            language,
            mergeStrategy,
            minPriority,
            maxConcurrent: parseInt(maxConcurrent, 10) || 3,
            fixedCostsMonthly: fixedCostsMonthly.trim() === "" ? null : Number(fixedCostsMonthly),
            revenueManualMonthly:
              revenueManual && revenueManualMonthly.trim() !== "" ? Number(revenueManualMonthly) : null,
            autoApproveWeekly: Math.max(0, parseInt(autoApproveWeekly, 10) || 0),
            obsTool: obsTool || null,
            obsUrl: obsUrl || null,
          }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error ?? "Не сохранилось");
        }
        setStatus("saved");
        router.refresh();
        if (savedTimer.current) clearTimeout(savedTimer.current);
        savedTimer.current = setTimeout(() => setStatus("idle"), 2000);
      } catch (e) {
        setStatus("error");
        setErrorMsg(e instanceof Error ? e.message : "Не сохранилось");
      }
    }, 600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    name,
    active,
    slug,
    domain,
    stagingUrl,
    localPath,
    branch,
    language,
    mergeStrategy,
    minPriority,
    maxConcurrent,
    fixedCostsMonthly,
    revenueManual,
    revenueManualMonthly,
    autoApproveWeekly,
    obsTool,
    obsUrl,
  ]);

  return (
    <div className="flex flex-col gap-8 max-w-2xl">
      {/* Project basics */}
      <section className="flex flex-col gap-4">
        <h3 className="text-sm font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
          Проект
        </h3>
        <InputField label="Название" value={name} onChange={setName} placeholder="My App" />

        <div className="flex flex-col gap-1">
          <label className="flex items-center gap-2 text-sm cursor-pointer" style={{ color: "var(--text)" }}>
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="cursor-pointer"
              style={{ accentColor: "var(--accent)" }}
            />
            Автопилот включён
          </label>
          <span className="text-xs" style={{ color: "var(--muted)" }}>
            Выключено — все рутины проекта на паузе, что бы ни стояло во вкладке «Рутины». Ничего не удаляется.
          </span>
        </div>

        <InputField label="Slug" value={slug} onChange={setSlug} placeholder="my-app" hint="Строчные буквы через дефис" />
        <InputField label="Домен" value={domain} onChange={setDomain} placeholder="app.example.com" hint="Где проект живёт в проде" />
        <InputField label="Staging URL" value={stagingUrl} onChange={setStagingUrl} placeholder="https://staging.example.com" hint="Необязательно. Страницы аудиты находят сами через sitemap.xml" />
        <InputField label="Путь на диске" value={localPath} onChange={setLocalPath} placeholder="/Users/you/code/my-app" hint="Абсолютный путь к checkout проекта — для кнопки «Открыть в cmux» и почты" />
        <InputField label="Основная ветка" value={branch} onChange={setBranch} placeholder="main" />

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium uppercase tracking-wider" style={{ color: "var(--muted)" }}>
            Язык общения
          </label>
          <div className="flex flex-wrap gap-1.5">
            {(LANGUAGES.some(([v]) => v === language) ? LANGUAGES : [[language, "🏳️", language] as [string, string, string], ...LANGUAGES]).map(([v, flag, label]) => (
              <button
                key={v}
                type="button"
                aria-pressed={language === v}
                onClick={() => setLanguage(v)}
                className="flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-sm"
                style={{
                  background: language === v ? "var(--surface-2)" : "transparent",
                  border: `1px solid ${language === v ? "var(--accent)" : "var(--border)"}`,
                  color: language === v ? "var(--text)" : "var(--muted)",
                }}
              >
                <span aria-hidden="true">{flag}</span>
                {label}
              </button>
            ))}
          </div>
          <span className="text-xs" style={{ color: "var(--muted)" }}>
            Для задач, комментариев, коммитов и чата. Сам продукт всегда на английском
          </span>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium uppercase tracking-wider" style={{ color: "var(--muted)" }}>
            Как фикс попадает в ветку
          </label>
          <select
            value={mergeStrategy}
            onChange={(e) => setMergeStrategy(e.target.value)}
            className="text-sm px-3 py-1.5 rounded cursor-pointer"
            style={{
              background: "var(--surface)",
              border: "1px solid var(--border)",
              color: "var(--text)",
              outline: "none",
              width: "100%",
            }}
          >
            <option value="pr">Через pull request (PR)</option>
            <option value="direct">Сразу пушем в ветку</option>
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium uppercase tracking-wider" style={{ color: "var(--muted)" }}>
            Рутин одновременно, не больше
          </label>
          <input
            type="number"
            min={1}
            max={10}
            value={maxConcurrent}
            onChange={(e) => setMaxConcurrent(e.target.value)}
            className="text-sm px-3 py-1.5 rounded font-mono"
            style={{
              background: "var(--surface)",
              border: "1px solid var(--border)",
              color: "var(--text)",
              outline: "none",
              width: 80,
            }}
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium uppercase tracking-wider" style={{ color: "var(--muted)" }}>
            Задач в неделю без твоего одобрения
          </label>
          <input
            type="number"
            min={0}
            max={50}
            value={autoApproveWeekly}
            onChange={(e) => setAutoApproveWeekly(e.target.value)}
            className="text-sm px-3 py-1.5 rounded font-mono"
            style={{
              background: "var(--surface)",
              border: "1px solid var(--border)",
              color: "var(--text)",
              outline: "none",
              width: 80,
            }}
          />
          <span className="text-xs" style={{ color: "var(--muted)" }}>
            Сколько задач рутины могут сразу одобрить за 7 дней (docs/auto-approve.md). Инциденты
            (критичные) не считаются. 0 — каждое улучшение ждёт тебя.
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-medium uppercase tracking-wider" style={{ color: "var(--muted)" }}>
            Откуда выручка
          </label>
          <div role="radiogroup" className="flex gap-1 self-start rounded-xl p-1" style={{ background: "var(--surface)" }}>
            {[[false, "Polar — сама"], [true, "Ввожу вручную"]].map(([v, label]) => (
              <button
                key={String(v)}
                type="button"
                role="radio"
                aria-checked={revenueManual === v}
                onClick={() => setRevenueManual(v as boolean)}
                className="cursor-pointer rounded-lg px-3 py-1.5 text-sm"
                style={{ background: revenueManual === v ? "var(--surface-2)" : "transparent", color: revenueManual === v ? "var(--text)" : "var(--muted)" }}
              >
                {label as string}
              </button>
            ))}
          </div>
          {revenueManual && (
            <span className="flex items-center gap-2 text-sm" style={{ color: "var(--muted)" }}>
              <input
                type="number"
                min={0}
                step="0.01"
                aria-label="Выручка, $ в месяц"
                value={revenueManualMonthly}
                onChange={(e) => setRevenueManualMonthly(e.target.value)}
                placeholder="0"
                className="text-sm px-3 py-1.5 rounded font-mono"
                style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text)", outline: "none", width: 120 }}
              />
              $ / мес
            </span>
          )}
          <span className="text-xs" style={{ color: "var(--muted)" }}>
            Или одно, или другое — не складываются. Ручная сумма заменяет цифру из Polar.
          </span>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium uppercase tracking-wider" style={{ color: "var(--muted)" }}>
            Постоянные расходы, $ / мес
          </label>
          <input
            type="number"
            min={0}
            step="0.01"
            value={fixedCostsMonthly}
            onChange={(e) => setFixedCostsMonthly(e.target.value)}
            placeholder="0"
            className="text-sm px-3 py-1.5 rounded font-mono"
            style={{
              background: "var(--surface)",
              border: "1px solid var(--border)",
              color: "var(--text)",
              outline: "none",
              width: 120,
            }}
          />
          <span className="text-xs" style={{ color: "var(--muted)" }}>
            Хостинг, платные сервисы, подписки. Прибыль за 7 дней вычитает 7/30 этой суммы. Разовые
            траты (каталоги, домены, реклама в постах) — в <code>docs/state/spend.csv</code>.
          </span>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium uppercase tracking-wider" style={{ color: "var(--muted)" }}>
            Минимальный приоритет задач
          </label>
          <input
            type="range"
            min={0}
            max={3}
            step={1}
            value={PRIORITY_LEVELS.indexOf(minPriority)}
            onChange={(e) => setMinPriority(PRIORITY_LEVELS[parseInt(e.target.value, 10)] ?? "medium")}
            className="cursor-pointer"
            style={{ accentColor: "var(--accent)", width: "100%", maxWidth: 320 }}
          />
          <div className="flex justify-between text-[11px] font-medium" style={{ width: "100%", maxWidth: 320 }}>
            {PRIORITY_LEVELS.map((p) => (
              <span
                key={p}
                style={{ color: p === minPriority ? "var(--accent)" : "var(--muted)" }}
              >
                {PRIORITY_RU[p]}
              </span>
            ))}
          </div>
          <span className="text-xs" style={{ color: "var(--muted)" }}>
            Ниже этого уровня рутины задач не заводят — находка остаётся в логе запуска. Старые задачи
            ниже порога подсвечены в списке.
          </span>
        </div>
      </section>

      {/* Integrations */}
      <section className="flex flex-col gap-4">
        <h3 className="text-sm font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
          Интеграции
        </h3>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium uppercase tracking-wider" style={{ color: "var(--muted)" }}>
            Мониторинг ошибок
          </label>
          <select
            value={obsTool}
            onChange={(e) => setObsTool(e.target.value)}
            className="text-sm px-3 py-1.5 rounded cursor-pointer"
            style={{
              background: "var(--surface)",
              border: "1px solid var(--border)",
              color: obsTool ? "var(--text)" : "var(--muted)",
              outline: "none",
              width: "100%",
            }}
          >
            <option value="">— нет —</option>
            <option value="SigNoz">SigNoz</option>
            <option value="Datadog">Datadog</option>
            <option value="Grafana">Grafana</option>
          </select>
        </div>

        <InputField label="Адрес мониторинга" value={obsUrl} onChange={setObsUrl} placeholder="https://..." />
      </section>

      {/* Save status */}
      <div className="flex items-center gap-3 h-5 text-sm">
        {status === "saving" && (
          <span style={{ color: "var(--muted)" }}>Сохраняю…</span>
        )}
        {status === "saved" && (
          <span style={{ color: "var(--green)" }}>Сохранено ✓</span>
        )}
        {status === "error" && (
          <span style={{ color: "var(--red)" }}>{errorMsg || "Не сохранилось"}</span>
        )}
        {initialValues.settingsUpdatedAt && status === "idle" && (
          <span className="text-xs" style={{ color: "var(--muted)" }}>
            Сохранено {new Date(initialValues.settingsUpdatedAt).toLocaleString("ru-RU")}
          </span>
        )}
      </div>
    </div>
  );
}
