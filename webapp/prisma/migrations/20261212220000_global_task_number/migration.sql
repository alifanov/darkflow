-- Task numbers become global across projects (4.98.0). The old per-project number
-- is kept in "legacyNumber"; every task is renumbered from 1001 by creation order,
-- so a global number (> 1000) never collides with an old one (<= 1000).
ALTER TABLE "Task" ADD COLUMN "legacyNumber" INTEGER;
UPDATE "Task" SET "legacyNumber" = "number";

DROP INDEX "Task_projectId_number_key";

UPDATE "Task" t SET "number" = 1000 + r.rn
FROM (SELECT id, row_number() OVER (ORDER BY "createdAt" NULLS FIRST, "updatedAt", id) AS rn FROM "Task") r
WHERE r.id = t.id;

CREATE SEQUENCE "Task_number_seq" OWNED BY "Task"."number";
SELECT setval('"Task_number_seq"', GREATEST(1000, (SELECT COALESCE(MAX("number"), 0) FROM "Task")));
ALTER TABLE "Task" ALTER COLUMN "number" SET DEFAULT nextval('"Task_number_seq"');

CREATE UNIQUE INDEX "Task_number_key" ON "Task"("number");
CREATE INDEX "Task_projectId_legacyNumber_idx" ON "Task"("projectId", "legacyNumber");
