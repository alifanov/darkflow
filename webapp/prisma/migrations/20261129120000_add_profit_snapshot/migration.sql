-- AlterTable
ALTER TABLE "AnalyticsSnapshot" ADD COLUMN     "costUsd7d" DOUBLE PRECISION,
ADD COLUMN     "fixedCosts7d" DOUBLE PRECISION,
ADD COLUMN     "otherSpend7d" DOUBLE PRECISION,
ADD COLUMN     "profit7d" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "fixedCostsMonthly" DOUBLE PRECISION;

