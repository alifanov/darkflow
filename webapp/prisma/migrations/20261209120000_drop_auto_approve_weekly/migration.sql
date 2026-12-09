-- Weekly auto-approve cap and «ask everything» mode removed (4.78.0 / 4.79.0). Values backed up to
-- ~/.darkflow/backups/2026-12-09-project-autoapproveweekly.csv.gz. Owner approved the DROP 2026-12-09.
ALTER TABLE "Project" DROP COLUMN "autoApproveWeekly";
