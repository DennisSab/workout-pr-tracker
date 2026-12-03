-- #34: add eight exercises used in the owner's Sep–Nov 2026 workout notes.
--
-- Data-only and additive, like 20261202090000_add_catalog_exercises: inserts
-- rows with fixed IDs, skips any name that already exists (case-insensitive,
-- trimmed), and never updates or deletes.
BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

INSERT INTO "public"."Exercise" ("id", "name", "muscleGroup")
SELECT new_exercise.id, new_exercise.name, new_exercise.muscle_group
FROM (
  VALUES
    ('c652eaad-32c2-4daf-87b3-d1a371e2969e', 'Chest Press Machine', 'Chest'),
    ('68ca3ca5-dc7b-42c2-a8d4-d6042f5b1d3e', 'Incline Chest Press Machine', 'Chest'),
    ('72ab55a7-c17b-49b1-abb3-25f442b96815', 'Barbell Bench Press', 'Chest'),
    ('2040e10a-252a-4787-ba49-19c2b295dac9', 'Vertical Traction Machine', 'Back'),
    ('6042ebe8-ac4a-442d-b481-938ef71d4da9', 'T-Bar Row', 'Back'),
    ('1c331e50-1eb7-4c52-8214-485c5082c310', 'EZ-Bar Bicep Curl', 'Biceps'),
    ('ef593d3d-c3f0-4283-946f-239a981151f6', 'Dumbbell Rear Delt Fly', 'Shoulders'),
    ('0c0a4ee8-e806-4aa7-99db-221d03206c86', 'Triceps Press Machine', 'Triceps')
) AS new_exercise (id, name, muscle_group)
WHERE NOT EXISTS (
  SELECT 1
  FROM "public"."Exercise" AS existing
  WHERE lower(btrim(existing.name)) = lower(btrim(new_exercise.name))
);

COMMIT;
