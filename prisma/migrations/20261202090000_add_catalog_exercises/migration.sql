-- #1: add four exercises to the shared catalog.
--
-- Data-only and additive: it inserts rows and never updates or deletes, so
-- existing exercises, workouts and sets are untouched. Each row is skipped if
-- an exercise with the same name (case-insensitive, trimmed) already exists,
-- so no duplicates are created and re-running is harmless. Fixed IDs keep
-- development and production identical.
BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

INSERT INTO "public"."Exercise" ("id", "name", "muscleGroup")
SELECT new_exercise.id, new_exercise.name, new_exercise.muscle_group
FROM (
  VALUES
    ('5acb089f-3a45-456a-9263-cbc21a1eb4d5', 'Plate Loaded Lat Pulldown', 'Back'),
    ('34aabb7b-d294-4ded-a6c1-f8a602cb57a7', 'Cable Bicep Curl', 'Biceps'),
    ('6ede5242-ddb5-4703-9649-95c1a35652d1', 'ISO Lateral Shoulder Press', 'Shoulders'),
    ('d237acb2-934f-4999-8a83-c5dcd3e53670', 'ISO Lateral Horizontal Bench Press', 'Chest')
) AS new_exercise (id, name, muscle_group)
WHERE NOT EXISTS (
  SELECT 1
  FROM "public"."Exercise" AS existing
  WHERE lower(btrim(existing.name)) = lower(btrim(new_exercise.name))
);

COMMIT;
