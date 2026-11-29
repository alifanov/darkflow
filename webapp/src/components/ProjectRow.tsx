"use client";

import { useRouter } from "next/navigation";
import { LocalTime } from "@/components/LocalTime";
import { formatUsd } from "@/lib/money";

const LANG_EMOJI: Record<string, string> = {
  russian: "🇷🇺",
  ru: "🇷🇺",
  english: "🇺🇸",
  en: "🇺🇸",
  spanish: "🇪🇸",
  es: "🇪🇸",
  french: "🇫🇷",
  fr: "🇫🇷",
  german: "🇩🇪",
  de: "🇩🇪",
  chinese: "🇨🇳",
  zh: "🇨🇳",
  japanese: "🇯🇵",
  ja: "🇯🇵",
  portuguese: "🇵🇹",
  pt: "🇵🇹",
  italian: "🇮🇹",
  it: "🇮🇹",
  korean: "🇰🇷",
  ko: "🇰🇷",
  arabic: "🇸🇦",
  ar: "🇸🇦",
  turkish: "🇹🇷",
  tr: "🇹🇷",
  polish: "🇵🇱",
  pl: "🇵🇱",
  ukrainian: "🇺🇦",
  uk: "🇺🇦",
};

function langEmoji(language: string): string {
  return LANG_EMOJI[language.toLowerCase()] ?? "🌐";
}

interface ProjectRowProps {
  index: number;
  id: string;
  name: string;
  active: boolean;
  domain: string | null;
  branch: string | null;
  language: string;
  proposedCount: number;
  approvedCount: number;
  snoozedCount?: number;
  needsHumanCount: number;
  totalIssues: number;
  errorCount: number;
  profit7d: number | null;
  lastRoutine: { routine: string; timestamp: string } | null;
}

export function ProjectRow({
  index,
  id,
  name,
  active,
  domain,
  branch,
  language,
  proposedCount,
  approvedCount,
  snoozedCount = 0,
  needsHumanCount,
  totalIssues,
  errorCount,
  profit7d,
  lastRoutine,
}: ProjectRowProps) {
  const router = useRouter();

  const navigate = (query = "") => router.push(`/projects/${id}${query}`);

  // A count cell jumps straight into the matching filtered view instead of the
  // unfiltered project page (the row's own handler).
  const drillDown = (query: string) => ({
    className: "py-3 px-4 text-right text-sm hover:underline underline-offset-2",
    onClick: (e: React.MouseEvent) => {
      e.stopPropagation();
      navigate(query);
    },
  });
  const noDrill = { className: "py-3 px-4 text-right text-sm" };

  return (
    <tr
      className="project-row cursor-pointer"
      onClick={() => navigate()}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          navigate();
        }
      }}
      role="link"
      tabIndex={0}
      style={{ borderBottom: "1px solid var(--border)", opacity: active ? 1 : 0.5 }}
    >
      {/* Index */}
      <td className="py-3 px-4 font-mono text-xs" style={{ color: "var(--muted)", width: "2.5rem" }}>
        {index}
      </td>

      {/* Name */}
      <td className="py-3 px-4 font-semibold" style={{ color: "var(--text)" }}>
        <span className="flex items-center gap-2">
          <span
            title={active ? "Routines active" : "Routines paused (Settings → Routines)"}
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              flexShrink: 0,
              background: active ? "var(--green)" : "var(--muted)",
            }}
          />
          {name}
        </span>
      </td>

      {/* Domain */}
      <td className="py-3 px-4 text-xs font-mono" style={{ color: "var(--muted)" }}>
        {domain ? (
          <a
            href={domain.startsWith("http") ? domain : `https://${domain}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="hover:underline"
            style={{ color: "var(--accent)" }}
          >
            {domain.replace(/^https?:\/\//, "")}
          </a>
        ) : (
          "—"
        )}
      </td>

      {/* Branch */}
      <td className="py-3 px-4 font-mono text-xs" style={{ color: "var(--muted)" }}>
        {branch ?? "—"}
      </td>

      {/* Language */}
      <td className="py-3 px-4 text-xs" style={{ color: "var(--muted)" }}>
        <span className="flex items-center gap-1">
          <span>{langEmoji(language)}</span>
          <span>{language}</span>
        </span>
      </td>

      {/* Open Issues */}
      <td className="py-3 px-4 text-right text-sm" style={{ color: "var(--text)" }}>
        {totalIssues}
      </td>

      {/* Needs approval */}
      <td
        {...(proposedCount > 0 ? drillDown("?filter=proposed") : noDrill)}
        style={{ color: proposedCount > 0 ? "var(--accent)" : "var(--muted)" }}
      >
        {proposedCount > 0 ? proposedCount : "—"}
      </td>

      {/* Approved */}
      <td
        {...(approvedCount + snoozedCount > 0 ? drillDown("?filter=approved") : noDrill)}
        style={{ color: approvedCount > 0 ? "var(--green)" : "var(--muted)" }}
        title={snoozedCount > 0 ? `${snoozedCount} snoozed until a future date — the worker skips those` : undefined}
      >
        {approvedCount > 0 ? approvedCount : "—"}
        {snoozedCount > 0 && (
          <span style={{ color: "var(--muted)", fontSize: "0.85em" }}> +{snoozedCount}⏸</span>
        )}
      </td>

      {/* Needs Human */}
      <td
        {...(needsHumanCount > 0 ? drillDown("?filter=needs-human") : noDrill)}
        style={{ color: needsHumanCount > 0 ? "#c084fc" : "var(--muted)" }}
      >
        {needsHumanCount > 0 ? `${needsHumanCount} 👤` : "—"}
      </td>

      {/* Errors (failed routine runs, last 7 days) */}
      <td
        {...(errorCount > 0 ? drillDown("?tab=logs") : noDrill)}
        style={{ color: errorCount > 0 ? "var(--red)" : "var(--muted)" }}
        title={errorCount > 0 ? `${errorCount} failed routine run(s) in the last 24h` : "No routine errors in the last 24h"}
      >
        {errorCount > 0 ? errorCount : "—"}
      </td>

      {/* Profit, last 7 days (latest AnalyticsSnapshot) */}
      <td
        className="py-3 px-4 text-right text-sm font-mono"
        style={{ color: profit7d == null ? "var(--muted)" : profit7d < 0 ? "var(--red)" : "var(--green)" }}
        title={profit7d == null ? "No revenue hook (.darkflow.d/revenue.sh) or no snapshot yet" : "Revenue − ads − one-off − fixed costs, last 7 days"}
      >
        {formatUsd(profit7d)}
      </td>

      {/* Last routine */}
      <td className="py-3 px-4 text-xs" style={{ color: "var(--muted)" }}>
        {lastRoutine ? (
          <span>
            {lastRoutine.routine} · <LocalTime date={lastRoutine.timestamp} />
          </span>
        ) : "—"}
      </td>
    </tr>
  );
}
