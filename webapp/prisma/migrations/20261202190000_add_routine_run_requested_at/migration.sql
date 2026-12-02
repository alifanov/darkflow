-- «Запустить сейчас»: a manual run request the worker picks up on its next tick. Additive, nullable.
ALTER TABLE "RoutineConfig" ADD COLUMN "runRequestedAt" TIMESTAMP(3);
