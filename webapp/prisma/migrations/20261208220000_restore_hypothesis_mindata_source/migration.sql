-- Undo 20261208210000: these were empty only because the markdown import never mapped them —
-- the hypothesis format requires both (agent-workflow.md, plan-hypotheses).
ALTER TABLE "Hypothesis" ADD COLUMN "minData" TEXT,
ADD COLUMN "source" TEXT;

-- Fill from the imported markdown table rows kept in notes ("| Minimum data | … |", "| Source | … |").
UPDATE "Hypothesis" SET "minData" = btrim(substring("notes" from '\|\s*Minimum data\s*\|([^|\n]+)\|'))
  WHERE "notes" ~* '\|\s*Minimum data\s*\|';
UPDATE "Hypothesis" SET "source" = btrim(substring("notes" from '\|\s*Source\s*\|([^|\n]+)\|'))
  WHERE "notes" ~* '\|\s*Source\s*\|';
