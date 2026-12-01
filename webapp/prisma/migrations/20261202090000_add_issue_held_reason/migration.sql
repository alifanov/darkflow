-- Why a routine's auto-approved task was held back as `proposed` (additive, nullable).
ALTER TABLE "Issue" ADD COLUMN "heldReason" TEXT;
