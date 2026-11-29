-- AlterTable
ALTER TABLE "Issue" ADD COLUMN     "autoApproved" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "autoApproveWeekly" INTEGER NOT NULL DEFAULT 5;

