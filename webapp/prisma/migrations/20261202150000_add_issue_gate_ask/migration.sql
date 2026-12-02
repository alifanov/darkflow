-- Today screen (4.56): which gate a task is, and the one-line question for the owner. Additive, nullable.
ALTER TABLE "Issue" ADD COLUMN "gate" TEXT;
ALTER TABLE "Issue" ADD COLUMN "ask" TEXT;
