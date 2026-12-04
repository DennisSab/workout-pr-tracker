-- #48: add Pull-Up to the shared catalog.
--
-- Data-only and additive: one insert with a fixed ID, skipped if the name
-- already exists (case-insensitive, trimmed). Never updates or deletes.
BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

INSERT INTO "public"."Exercise" ("id", "name", "muscleGroup")
SELECT new_exercise.id, new_exercise.name, new_exercise.muscle_group
FROM (
  VALUES
    ('1cca3c15-6749-44db-853c-431666345f32', 'Pull-Up', 'Back')
) AS new_exercise (id, name, muscle_group)
WHERE NOT EXISTS (
  SELECT 1
  FROM "public"."Exercise" AS existing
  WHERE lower(btrim(existing.name)) = lower(btrim(new_exercise.name))
);

COMMIT;
