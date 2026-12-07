-- Rename only: keeps every row. (A generated migration would DROP "Issue" and CREATE "Task".)
ALTER TABLE "Issue" RENAME TO "Task";
ALTER TABLE "Task" RENAME CONSTRAINT "Issue_pkey" TO "Task_pkey";
ALTER TABLE "Task" RENAME CONSTRAINT "Issue_projectId_fkey" TO "Task_projectId_fkey";
ALTER INDEX "Issue_projectId_number_key" RENAME TO "Task_projectId_number_key";
ALTER INDEX "Issue_createdAt_idx" RENAME TO "Task_createdAt_idx";
ALTER INDEX "Issue_closedAt_idx" RENAME TO "Task_closedAt_idx";
ALTER INDEX "Issue_status_idx" RENAME TO "Task_status_idx";
ALTER INDEX "Issue_projectId_status_idx" RENAME TO "Task_projectId_status_idx";
