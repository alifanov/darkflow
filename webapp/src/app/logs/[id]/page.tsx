import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Markdown } from "@/components/Markdown";
import { LocalTime } from "@/components/LocalTime";
import { summaryRu } from "@/lib/routines";
import { readTranscript } from "@/lib/transcript";

export const dynamic = "force-dynamic";

const box = "rounded-lg px-4 py-2.5";

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const log = await prisma.routineLog.findUnique({ where: { id }, include: { project: { select: { name: true } } } });
  if (!log) notFound();
  const steps = log.sessionId ? readTranscript(log.sessionId) : null;
  const calls = steps?.filter((s) => s.kind === "tool").length ?? 0;

  return (
    <div className="flex min-w-0 flex-col gap-6 [overflow-wrap:anywhere]">
      <Link href="/" className="text-sm" style={{ color: "var(--accent)" }}>
        ‹ Обзор
      </Link>
      <div className="flex flex-col gap-2">
        <h1 className="font-mono text-[28px] font-bold leading-tight tracking-tight">{log.routine}</h1>
        <span className="text-sm" style={{ color: "var(--muted)" }}>
          {log.project.name} · <LocalTime date={log.timestamp} /> · {summaryRu(log.summary)}
          {log.durationSec != null && ` · ${Math.round(log.durationSec / 60)} мин`}
          {log.costUsd != null && ` · $${log.costUsd.toFixed(2)}`}
          {steps && ` · ${calls} вызовов инструментов`}
        </span>
      </div>

      {!steps && (
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          {log.sessionId
            ? "Расшифровки уже нет на диске — Claude Code чистит сессии старше 30 дней."
            : "Для этого запуска расшифровка не сохранялась (до 4.91 или Codex). Ниже — только итоговый отчёт."}
        </p>
      )}

      {steps ? (
        <div className="flex flex-col gap-1.5">
          {steps.map((s, i) =>
            s.kind === "text" ? (
              <div key={i} className={`${box} text-sm`} style={{ background: "var(--surface)" }}>
                <Markdown>{s.text}</Markdown>
              </div>
            ) : s.kind === "tool" ? (
              <div key={i} className={`${box} font-mono text-xs`} style={{ border: "1px solid var(--border)" }}>
                <span style={{ color: "var(--accent)" }}>▸ {s.name}</span> <span className="whitespace-pre-wrap">{s.input}</span>
              </div>
            ) : (
              s.text && (
                <details key={i} className="ml-6">
                  <summary className="cursor-pointer text-xs" style={{ color: s.error ? "var(--red)" : "var(--muted)" }}>
                    {s.error ? "ошибка" : "результат"} · {s.text.split("\n")[0].slice(0, 120)}
                  </summary>
                  <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words px-4 py-2 font-mono text-xs" style={{ color: "var(--muted)" }}>
                    {s.text}
                  </pre>
                </details>
              )
            ),
          )}
        </div>
      ) : (
        log.output && (
          <div className={`${box} text-sm`} style={{ background: "var(--surface)" }}>
            <Markdown>{log.output}</Markdown>
          </div>
        )
      )}
    </div>
  );
}
