-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "hypothesisId" TEXT;

-- CreateTable
CREATE TABLE "Observation" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "taskId" TEXT,
    "hypothesisId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeen" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Observation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ObservationSighting" (
    "id" TEXT NOT NULL,
    "observationId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "runId" TEXT,
    "note" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ObservationSighting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Hypothesis" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT,
    "bet" TEXT NOT NULL,
    "stage" TEXT NOT NULL DEFAULT 'testing',
    "until" TIMESTAMP(3),
    "metric" TEXT,
    "baseline" TEXT,
    "method" TEXT,
    "surface" TEXT,
    "ownerAudit" TEXT,
    "minData" TEXT,
    "rollback" TEXT,
    "before" TEXT,
    "after" TEXT,
    "moneySpent" DOUBLE PRECISION,
    "source" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "Hypothesis_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Observation_projectId_status_idx" ON "Observation"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Observation_projectId_key_key" ON "Observation"("projectId", "key");

-- CreateIndex
CREATE INDEX "ObservationSighting_observationId_at_idx" ON "ObservationSighting"("observationId", "at");

-- CreateIndex
CREATE INDEX "Hypothesis_projectId_stage_idx" ON "Hypothesis"("projectId", "stage");

-- CreateIndex
CREATE UNIQUE INDEX "Hypothesis_projectId_key_key" ON "Hypothesis"("projectId", "key");

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_hypothesisId_fkey" FOREIGN KEY ("hypothesisId") REFERENCES "Hypothesis"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Observation" ADD CONSTRAINT "Observation_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Observation" ADD CONSTRAINT "Observation_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Observation" ADD CONSTRAINT "Observation_hypothesisId_fkey" FOREIGN KEY ("hypothesisId") REFERENCES "Hypothesis"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObservationSighting" ADD CONSTRAINT "ObservationSighting_observationId_fkey" FOREIGN KEY ("observationId") REFERENCES "Observation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Hypothesis" ADD CONSTRAINT "Hypothesis_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

