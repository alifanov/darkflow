import { prisma } from "@/lib/prisma";
import { IssueTableRow, type IssueComment } from "@/components/IssueTableRow";

export const dynamic = "force-dynamic";

const PRIORITY_ORDER: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

type Row = {
  issue: Parameters<typeof IssueTableRow>[0]["issue"];
  project: { name: string; href: string };
};

// Global queue of every issue awaiting approval (status:proposed) across all
// projects — so the user doesn't have to open each project to triage.
// Paused projects' proposals are folded away: they can't run anyway, and most
// predate the gate rules (docs/auto-approve.md), so they only bury the live ones.
export default async function ApprovalsPage() {
  const projects = await prisma.project.findMany({
    select: {
      id: true,
      name: true,
      active: true,
      issues: {
        // A task bounced back by fix-issues gets status "needs-human", not
        // "proposed", so it no longer lands here asking to be re-approved
        // forever — it shows on the project page's "Needs Human" card instead.
        where: { status: "proposed" },
        orderBy: { number: "desc" },
      },
    },
  });

  const toRows = (active: boolean): Row[] =>
    projects
      .filter((p) => p.active === active)
      .flatMap((p) =>
        p.issues.map((i) => ({
          issue: { ...i, comments: (i.comments ?? null) as IssueComment[] | null },
          project: { name: p.name, href: `/projects/${p.id}` },
        })),
      )
      .sort((a, b) => {
        const pa = PRIORITY_ORDER[a.issue.priority ?? ""] ?? 99;
        const pb = PRIORITY_ORDER[b.issue.priority ?? ""] ?? 99;
        if (pa !== pb) return pa - pb;
        return b.issue.number - a.issue.number;
      });

  const rows = toRows(true);
  const pausedRows = toRows(false);

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6" style={{ color: "var(--text)" }}>
        Needs approval ({rows.length})
      </h1>

      {rows.length === 0 ? (
        <p style={{ color: "var(--muted)" }}>Nothing waiting for approval in active projects.</p>
      ) : (
        <IssueTable rows={rows} />
      )}

      {pausedRows.length > 0 && (
        <details className="mt-8">
          <summary className="cursor-pointer text-sm" style={{ color: "var(--muted)" }}>
            {pausedRows.length} more from paused projects — they won&apos;t run until the project is resumed
          </summary>
          <div className="mt-4">
            <IssueTable rows={pausedRows} />
          </div>
        </details>
      )}
    </div>
  );
}

function IssueTable({ rows }: { rows: Row[] }) {
  return (
    <div style={{ border: "1px solid var(--border)", borderRadius: 8, overflow: "hidden" }}>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr style={{ background: "var(--surface)", borderBottom: "1px solid var(--border)" }}>
            {["Project", "#", "Title", "Priority", "Status", "Actions"].map((col) => (
              <th
                key={col}
                className="py-2 px-4 text-xs font-medium uppercase tracking-wider text-left"
                style={{ color: "var(--muted)" }}
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ issue, project }) => (
            <IssueTableRow
              key={issue.id}
              issue={issue}
              project={project}
              showApprove
              showLaunch
              showClose
              showTaskLink
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
