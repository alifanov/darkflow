import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Markdown } from "@/components/Markdown";
import { MailTaskActions } from "@/components/MailTaskActions";
import { MailNewTask } from "@/components/MailNewTask";
import { STATUS_LABEL_RU } from "@/lib/task-status";

export const dynamic = "force-dynamic";

type Comment = { author?: string; body?: string; createdAt?: string };

// Some senders put HTML in the text part. Show it as plain text: line breaks kept, tags and
// common entities dropped. ponytail: regex strip, no sanitizer — the result is rendered as text.
function plainText(body: string): string {
  if (!/<(p|div|br|table|span|a)[\s>/]/i.test(body)) return body;
  return body
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// One email and the tasks the worker made from it (matched by the Message-ID line it
// writes into the task body).
export default async function MailPage({ params }: { params: Promise<{ id: string; mailId: string }> }) {
  const { id, mailId } = await params;
  const email = await prisma.email.findFirst({
    where: { id: mailId, projectId: id },
    include: { project: { select: { name: true, repoUrl: true } } },
  });
  if (!email) notFound();

  const tasks = email.messageId.startsWith("uid:")
    ? []
    : await prisma.issue.findMany({
        where: { projectId: id, body: { contains: email.messageId } },
        orderBy: { number: "desc" },
      });
  const when = email.sentAt?.toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <Link href={`/projects/${id}?tab=mailbox`} className="text-sm" style={{ color: "var(--muted)" }}>
        ← {email.project.name} · почта
      </Link>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[28px] font-semibold tracking-tight [text-wrap:balance]">{email.subject || "(без темы)"}</h1>
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          <span className="font-mono" style={{ color: "var(--text)" }}>{email.fromAddr}</span>
          {when && <> · {when}</>}
        </p>
      </div>

      <pre
        className="max-h-[480px] overflow-auto whitespace-pre-wrap break-words rounded-2xl p-5 font-sans text-[15px] leading-relaxed"
        style={{ background: "var(--surface)", color: "var(--text)" }}
      >
        {plainText(email.body) || "(пустое письмо)"}
      </pre>

      <MailNewTask
        repoUrl={email.project.repoUrl}
        subject={email.subject || "(без темы)"}
        from={email.fromAddr}
        messageId={email.messageId}
        body={plainText(email.body)}
      />

      <section className="flex flex-col gap-3">
        <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "var(--muted)" }}>
          <span className="inline-block h-2 w-2 rounded-sm" style={{ background: "var(--accent)" }} />
          Что с ним делает агент
        </h2>
        {tasks.length === 0 && (
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            Задачи по письму нет — воркер заводит её на следующем разборе почты.
          </p>
        )}
        {tasks.map((t) => {
          const comments = (t.comments ?? []) as Comment[];
          const draft = [...comments].reverse().find((c) => /^\s*(Reply|Reply draft):/i.test(c.body ?? ""));
          const triage = [...comments].reverse().find((c) => /^\s*Triage:/i.test(c.body ?? ""));
          return (
            <div key={t.id} className="flex flex-col gap-3 rounded-2xl p-5" style={{ background: "var(--surface)" }}>
              <div className="flex flex-wrap items-center gap-3">
                <Link href={`/tasks/${t.id}`} className="font-medium hover:underline" style={{ color: "var(--text)" }}>
                  #{t.number} {t.title}
                </Link>
                <span className="rounded-full px-2.5 py-0.5 text-xs" style={{ background: "var(--surface-2)", color: "var(--muted)" }}>
                  {STATUS_LABEL_RU[t.status] ?? t.status}
                  {t.action && ` · ${t.action === "reply" ? "ответ" : "фикс"}`}
                </span>
              </div>
              {triage?.body && (
                <div className="text-sm" style={{ color: "var(--muted)" }}>
                  <Markdown>{triage.body}</Markdown>
                </div>
              )}
              {draft?.body && (
                <div className="rounded-xl p-4 text-sm" style={{ background: "var(--bg)", color: "var(--text)" }}>
                  <Markdown>{draft.body}</Markdown>
                </div>
              )}
              <MailTaskActions issueId={t.id} closed={t.status === "closed"} hasDraft={!!draft?.body} />
            </div>
          );
        })}
      </section>
    </div>
  );
}
