"use client";

import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const MD_COMPONENTS = {
  code: ({ children, className }: { children?: ReactNode; className?: string }) => {
    const isBlock = className?.includes("language-");
    return isBlock ? (
      <pre className="font-mono text-[0.9em] whitespace-pre-wrap break-words rounded p-2 my-1" style={{ background: "var(--card)", color: "var(--text)" }}>
        <code>{children}</code>
      </pre>
    ) : (
      <code className="font-mono px-1 rounded text-[0.9em]" style={{ background: "var(--card)", color: "var(--text)" }}>{children}</code>
    );
  },
  pre: ({ children }: { children?: ReactNode }) => <>{children}</>,
  p: ({ children }: { children?: ReactNode }) => <p className="mb-2 last:mb-0 whitespace-pre-line">{children}</p>,
  ul: ({ children }: { children?: ReactNode }) => <ul className="list-disc pl-4 mb-1">{children}</ul>,
  ol: ({ children }: { children?: ReactNode }) => <ol className="list-decimal pl-4 mb-1">{children}</ol>,
  li: ({ children }: { children?: ReactNode }) => <li className="mb-0.5">{children}</li>,
  h1: ({ children }: { children?: ReactNode }) => <h1 className="text-[1.3em] font-bold mt-3 mb-2 first:mt-0">{children}</h1>,
  h2: ({ children }: { children?: ReactNode }) => <h2 className="text-[1.15em] font-semibold mt-3 mb-2 first:mt-0">{children}</h2>,
  h3: ({ children }: { children?: ReactNode }) => <h3 className="text-[1.05em] font-semibold mt-3 mb-1.5 first:mt-0">{children}</h3>,
  strong: ({ children }: { children?: ReactNode }) => <strong className="font-semibold">{children}</strong>,
  em: ({ children }: { children?: ReactNode }) => <em className="italic">{children}</em>,
  hr: () => <hr className="my-2 border-t" style={{ borderColor: "var(--border)" }} />,
  blockquote: ({ children }: { children?: ReactNode }) => (
    <blockquote className="border-l-2 pl-2 my-1 italic" style={{ borderColor: "var(--muted)", color: "var(--muted)" }}>
      {children}
    </blockquote>
  ),
  table: ({ children }: { children?: ReactNode }) => (
    <div className="overflow-x-auto my-2">
      <table className="text-[0.95em] border-collapse w-auto" style={{ borderColor: "var(--border)" }}>{children}</table>
    </div>
  ),
  thead: ({ children }: { children?: ReactNode }) => <thead>{children}</thead>,
  tbody: ({ children }: { children?: ReactNode }) => <tbody>{children}</tbody>,
  tr: ({ children }: { children?: ReactNode }) => <tr style={{ borderBottom: "1px solid var(--border)" }}>{children}</tr>,
  th: ({ children }: { children?: ReactNode }) => (
    <th className="px-3 py-1 text-left font-semibold" style={{ borderBottom: "1px solid var(--border)", color: "var(--muted)" }}>
      {children}
    </th>
  ),
  td: ({ children }: { children?: ReactNode }) => <td className="px-3 py-1">{children}</td>,
};

// Notes imported from hypotheses.md are bare table rows ("| H-048 | text | … |") with no header,
// which Markdown renders as plain text with pipes: turn each such row into one paragraph per cell.
// Each run of such rows is converted on its own, so trailing prose ("Evidence: 2/3") doesn't block it.
function bareRows(md: string) {
  if (/^[ \t]*\|[\s:|-]+\|[ \t]*$/m.test(md)) return md; // has a separator row: a real GFM table
  return md.replace(/(?:^[ \t]*\|.*\|[ \t]*(?:\n|$))+/gm, (block) =>
    block.trim().split("\n").map((l) => l.trim().replace(/^\|\s*|\s*\|$/g, "").split(/\s+\|\s+/).join("\n\n")).join("\n\n---\n\n") + "\n\n",
  );
}

// Field lines ("**От:** Name <a@b.com>", "**Message-ID:** <id@host>") would turn "<a@b>" into a
// bare autolink and drop the brackets: escape "<" on such lines so the value shows as written.
const fieldLines = (md: string) => md.replace(/^\*\*[^*\n]+:\*\*.*$/gm, (l) => l.replace(/</g, "&lt;"));

export function Markdown({ children }: { children: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={MD_COMPONENTS}>
      {fieldLines(bareRows(children))}
    </ReactMarkdown>
  );
}
