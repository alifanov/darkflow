-- Owner disagreed with a task the loop did on its own; retro counts these.
ALTER TABLE "Issue" ADD COLUMN "disputed" BOOLEAN NOT NULL DEFAULT false;
