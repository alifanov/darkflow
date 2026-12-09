-- Wall-clock duration of an agent run, sent by the worker since 4.86.0. Additive, nullable.
ALTER TABLE "RoutineLog" ADD COLUMN "durationSec" INTEGER;
