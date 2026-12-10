"use client";

import { useState } from "react";
import Link from "next/link";
import { LocalTime } from "@/components/LocalTime";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface LogRowProps {
  id: string;
  routine: string;
  summary: string;
  output: string | null;
  sessionId?: string | null;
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

export function LogRow({ id, routine, summary, output, sessionId, costUsd, totalTokens, timestamp, isError, project }: LogRowProps) {
  const [open, setOpen] = useState(false);
  const expandable = !!output || !!sessionId;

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
            {sessionId && (
              <Link href={`/logs/${id}`} className="mb-2 block text-sm" style={{ color: "var(--accent)" }}>
                весь ход работы →
              </Link>
            )}
            {output && (
            <div
              className="text-xs overflow-auto max-h-[500px] p-3 rounded prose prose-invert prose-xs max-w-none"
              style={{ background: "var(--bg)", color: "var(--text)", lineHeight: 1.5 }}
            >
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  code: ({ children, className }) => {
                    const isBlock = className?.includes("language-");
                    return isBlock ? (
                      <pre className="font-mono text-xs whitespace-pre-wrap break-words rounded p-2 my-1" style={{ background: "var(--card)", color: "var(--text)" }}>
                        <code>{children}</code>
                      </pre>
                    ) : (
                      <code className="font-mono px-1 rounded text-xs" style={{ background: "var(--card)", color: "var(--text)" }}>{children}</code>
                    );
                  },
                  pre: ({ children }) => <>{children}</>,
                  p: ({ children }) => <p className="mb-1 last:mb-0">{children}</p>,
                  ul: ({ children }) => <ul className="list-disc pl-4 mb-1">{children}</ul>,
                  ol: ({ children }) => <ol className="list-decimal pl-4 mb-1">{children}</ol>,
                  li: ({ children }) => <li className="mb-0.5">{children}</li>,
                  h1: ({ children }) => <h1 className="text-sm font-bold mb-1">{children}</h1>,
                  h2: ({ children }) => <h2 className="text-sm font-semibold mb-1">{children}</h2>,
                  h3: ({ children }) => <h3 className="text-xs font-semibold mb-1">{children}</h3>,
                  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
                  em: ({ children }) => <em className="italic">{children}</em>,
                  hr: () => <hr className="my-2 border-t" style={{ borderColor: "var(--border)" }} />,
                  blockquote: ({ children }) => (
                    <blockquote className="border-l-2 pl-2 my-1 italic" style={{ borderColor: "var(--muted)", color: "var(--muted)" }}>
                      {children}
                    </blockquote>
                  ),
                  table: ({ children }) => (
                    <div className="overflow-x-auto my-2">
                      <table className="text-xs border-collapse w-auto" style={{ borderColor: "var(--border)" }}>{children}</table>
                    </div>
                  ),
                  thead: ({ children }) => <thead>{children}</thead>,
                  tbody: ({ children }) => <tbody>{children}</tbody>,
                  tr: ({ children }) => <tr style={{ borderBottom: "1px solid var(--border)" }}>{children}</tr>,
                  th: ({ children }) => (
                    <th className="px-3 py-1 text-left font-semibold" style={{ borderBottom: "1px solid var(--border)", color: "var(--muted)" }}>
                      {children}
                    </th>
                  ),
                  td: ({ children }) => <td className="px-3 py-1">{children}</td>,
                }}
              >
                {output}
              </ReactMarkdown>
            </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
