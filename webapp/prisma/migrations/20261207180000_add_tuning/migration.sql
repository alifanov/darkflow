-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "tuning" JSONB;

-- CreateTable
CREATE TABLE "TuningChange" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "param" TEXT NOT NULL,
    "from" INTEGER NOT NULL,
    "to" INTEGER NOT NULL,
    "why" TEXT NOT NULL,
    "watch" TEXT,
    "actor" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revertedAt" TIMESTAMP(3),

    CONSTRAINT "TuningChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TuningChange_projectId_at_idx" ON "TuningChange"("projectId", "at");

-- AddForeignKey
ALTER TABLE "TuningChange" ADD CONSTRAINT "TuningChange_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

