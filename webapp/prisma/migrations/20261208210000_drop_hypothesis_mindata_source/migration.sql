-- Empty in all hypotheses (backup: ~/.darkflow/backups/2026-12-08-hypothesis-mindata-source.csv.gz).
-- "Enough data" is the project tuning (minData*); the source of a bet is its observations.
ALTER TABLE "Hypothesis" DROP COLUMN "minData",
DROP COLUMN "source";
