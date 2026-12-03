-- #46: remember the order exercises were done in.
--
-- Additive: a nullable column, so the previous app version keeps working
-- while this is applied before the new one is deployed.
BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

ALTER TABLE "public"."WorkoutSet" ADD COLUMN "exerciseOrder" INTEGER;

-- Backfill: sets are never updated in place (editing deletes and re-inserts
-- them), so their physical position reflects the order they were inserted in.
-- Only the new column is written.
WITH positioned AS (
  SELECT "id", "workoutId", "exerciseId",
         row_number() OVER (PARTITION BY "workoutId" ORDER BY ctid) AS position
  FROM "public"."WorkoutSet"
),
firsts AS (
  SELECT "workoutId", "exerciseId", min(position) AS first_position
  FROM positioned
  GROUP BY "workoutId", "exerciseId"
),
ranked AS (
  SELECT "workoutId", "exerciseId",
         row_number() OVER (PARTITION BY "workoutId" ORDER BY first_position) - 1 AS exercise_order
  FROM firsts
)
UPDATE "public"."WorkoutSet" AS target
SET "exerciseOrder" = ranked.exercise_order
FROM ranked
WHERE target."workoutId" = ranked."workoutId"
  AND target."exerciseId" = ranked."exerciseId";

COMMIT;
