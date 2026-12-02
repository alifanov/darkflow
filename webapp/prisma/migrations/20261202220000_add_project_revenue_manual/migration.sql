-- Owner-typed monthly revenue; replaces the worker-reported figure when set.
ALTER TABLE "Project" ADD COLUMN "revenueManualMonthly" DOUBLE PRECISION;
