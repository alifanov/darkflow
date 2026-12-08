-- Task.resolution: a closed task is done, rejected or a duplicate. Metrics count only `done`.
ALTER TABLE "Task" ADD COLUMN "resolution" TEXT;
UPDATE "Task" SET "resolution" = 'done' WHERE "status" = 'closed';
UPDATE "Task" t SET "resolution" = 'rejected'
  WHERE t."status" = 'closed'
    AND EXISTS (SELECT 1 FROM "TaskEvent" e WHERE e."taskId" = t."id" AND e."kind" = 'status' AND e."to" = 'closed' AND e."note" = 'rejected');

-- The one stray priority value; the API validates priority from now on.
UPDATE "Task" SET "priority" = 'medium' WHERE "priority" = 'p2';

-- "obs" read as Observation; these are the observability tool.
ALTER TABLE "Project" RENAME COLUMN "obsTool" TO "observabilityTool";
ALTER TABLE "Project" RENAME COLUMN "obsUrl" TO "observabilityUrl";
