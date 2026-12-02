import Link from "next/link";
import { LocalTime } from "@/components/LocalTime";

interface MailboxRowProps {
  href: string;
  fromAddr: string;
  subject: string;
  seen: boolean;
  sentAt: string | null;
}

// One email in the project's mailbox list; the subject and the arrow open the email page.
export function MailboxRow({ href, fromAddr, subject, seen, sentAt }: MailboxRowProps) {
  const weight = seen ? 400 : 600;
  return (
    <tr className="project-row" style={{ borderBottom: "1px solid var(--border)" }}>
      <td className="py-3 px-4 text-xs font-mono whitespace-nowrap" style={{ color: "var(--muted)" }}>
        {sentAt ? <LocalTime date={sentAt} /> : "—"}
      </td>
      <td className="py-3 px-4 text-sm" style={{ color: "var(--text)", fontWeight: weight }}>
        <div className="flex items-center gap-2">
          {!seen && <span style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--accent)", display: "inline-block", flexShrink: 0 }} />}
          <span className="max-w-xs truncate">{fromAddr || "—"}</span>
        </div>
      </td>
      <td className="py-3 px-4 text-sm" style={{ fontWeight: weight }}>
        <Link href={href} className="hover:underline" style={{ color: "var(--text)" }}>
          {subject || "(без темы)"}
        </Link>
      </td>
      <td className="py-3 px-4 text-xs text-right" style={{ width: "3rem" }}>
        <Link href={href} aria-label="Открыть письмо" style={{ color: "var(--muted)" }}>
          →
        </Link>
      </td>
    </tr>
  );
}
