"use client";

import { useState } from "react";
import { LocalTime } from "@/components/LocalTime";
import { Markdown } from "@/components/Markdown";

interface LogRowProps {
  id: string;
  routine: string;
  summary: string;
  output: string | null;
  costUsd?: number | null;
  totalTokens?: number | null;
  timestamp: string;
  isError?: boolean;
  project?: string;
}

// The worker writes each routine's outcome as `ran <name> — ok` on success or
// `ran <name> — exit:N` on failure, so an `exit:` marker flags a failed run.
export function logIsError(summary: string): boolean {
  return summary.includes("exit:");
}

export function LogRow({ id, routine, summary, output, costUsd, totalTokens, timestamp, isError, project }: LogRowProps) {
  const [open, setOpen] = useState(false);
  const expandable = !!output;

  return (
    <>
      <tr
        className="project-row"
        onClick={expandable ? () => setOpen((o) => !o) : undefined}
        style={{
          borderBottom: open ? undefined : "1px solid var(--border)",
          cursor: expandable ? "pointer" : "default",
        }}
      >
        <td className="py-3 px-4 text-xs font-mono" style={{ color: "var(--muted)" }}>
          <LocalTime date={timestamp} />
        </td>
        {project != null && (
          <td className="py-3 px-4 text-sm" style={{ color: "var(--muted)" }}>
            {project}
          </td>
        )}
        <td className="py-3 px-4">
          <span
            className="rounded-full px-2 py-0.5 text-xs font-medium font-mono"
            style={{ background: "var(--bg)", color: "var(--text)", border: "1px solid var(--border)" }}
          >
            {routine}
          </span>
        </td>
        <td className="py-3 px-4 text-sm" style={{ color: "var(--text)" }}>
          {summary}
        </td>
        <td className="py-3 px-4">
          {isError ? (
            <span
              className="rounded-full px-2 py-0.5 text-xs font-medium"
              style={{ background: "rgba(239,68,68,0.12)", color: "#ef4444", border: "1px solid rgba(239,68,68,0.3)" }}
            >
              Error
            </span>
          ) : (
            <span
              className="rounded-full px-2 py-0.5 text-xs font-medium"
              style={{ background: "rgba(34,197,94,0.10)", color: "#22c55e", border: "1px solid rgba(34,197,94,0.25)" }}
            >
              OK
            </span>
          )}
        </td>
        <td className="py-3 px-4 text-xs text-right font-mono" style={{ color: "var(--muted)" }}>
          {totalTokens != null ? totalTokens.toLocaleString() : "—"}
        </td>
        <td className="py-3 px-4 text-xs text-right font-mono" style={{ color: "var(--muted)" }}>
          {costUsd != null ? `$${costUsd.toFixed(4)}` : "—"}
        </td>
        <td className="py-3 px-4 text-xs text-right" style={{ color: "var(--muted)", width: "3rem" }}>
          {expandable && (open ? "▾" : "▶")}
        </td>
      </tr>
      {open && expandable && (
        <tr style={{ borderBottom: "1px solid var(--border)" }}>
          <td colSpan={project != null ? 8 : 7} className="px-4 pb-4 pt-1">
            {output && (
            <div
              className="text-xs overflow-auto max-h-[500px] p-3 rounded prose prose-invert prose-xs max-w-none"
              style={{ background: "var(--bg)", color: "var(--text)", lineHeight: 1.5 }}
            >
              <Markdown>{output}</Markdown>
            </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
