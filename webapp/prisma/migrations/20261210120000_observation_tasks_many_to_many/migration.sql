-- One observation → many tasks. The existing single links are copied into the join table
-- before the column goes, so no link is lost.

-- CreateTable
CREATE TABLE "_ObservationToTask" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_ObservationToTask_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_ObservationToTask_B_index" ON "_ObservationToTask"("B");

-- AddForeignKey
ALTER TABLE "_ObservationToTask" ADD CONSTRAINT "_ObservationToTask_A_fkey" FOREIGN KEY ("A") REFERENCES "Observation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ObservationToTask" ADD CONSTRAINT "_ObservationToTask_B_fkey" FOREIGN KEY ("B") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Copy the links
INSERT INTO "_ObservationToTask" ("A", "B") SELECT "id", "taskId" FROM "Observation" WHERE "taskId" IS NOT NULL;

-- DropForeignKey
ALTER TABLE "Observation" DROP CONSTRAINT "Observation_taskId_fkey";

-- AlterTable
ALTER TABLE "Observation" DROP COLUMN "taskId";
