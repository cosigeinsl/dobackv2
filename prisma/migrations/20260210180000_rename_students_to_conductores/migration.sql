-- Renombrar students → conductores (plan formacion conductores)
-- Tablas: students, student_badges, student_progress, student_exercises
-- Columnas: student_id → conductor_id, student_name → conductor_name en evaluations

-- 1. Renombrar tabla principal
ALTER TABLE students RENAME TO conductores;

-- 2. student_badges: renombrar tabla y columna
ALTER TABLE student_badges RENAME TO conductor_badges;
ALTER TABLE conductor_badges RENAME COLUMN student_id TO conductor_id;
ALTER INDEX idx_student_badges_student RENAME TO idx_conductor_badges_conductor;
ALTER INDEX student_badges_unique RENAME TO conductor_badges_unique;

-- 3. student_progress: renombrar tabla y columna
ALTER TABLE student_progress RENAME TO conductor_progress;
ALTER TABLE conductor_progress RENAME COLUMN student_id TO conductor_id;
ALTER INDEX idx_student_progress_student RENAME TO idx_conductor_progress_conductor;
ALTER INDEX student_progress_unique RENAME TO conductor_progress_unique;

-- 4. student_exercises: renombrar tabla y columnas
ALTER TABLE student_exercises RENAME TO conductor_exercises;
ALTER TABLE conductor_exercises RENAME COLUMN student_id TO conductor_id;
ALTER TABLE conductor_exercises RENAME COLUMN student_name TO conductor_name;
ALTER INDEX idx_student_exercises_case RENAME TO idx_conductor_exercises_case;
ALTER INDEX idx_student_exercises_student RENAME TO idx_conductor_exercises_conductor;
ALTER INDEX idx_student_exercises_org RENAME TO idx_conductor_exercises_org;
ALTER INDEX idx_student_exercises_status RENAME TO idx_conductor_exercises_status;
ALTER INDEX idx_student_exercises_submitted RENAME TO idx_conductor_exercises_submitted;

-- 5. evaluations: renombrar columnas
ALTER TABLE evaluations RENAME COLUMN student_id TO conductor_id;
ALTER TABLE evaluations RENAME COLUMN student_name TO conductor_name;
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_evaluations_student') THEN
        ALTER INDEX idx_evaluations_student RENAME TO idx_evaluations_conductor;
    END IF;
END $$;

-- 6. evaluations.exercise_id: FK apunta a student_exercises (ahora conductor_exercises)
-- La FK se actualiza automáticamente al renombrar la tabla

-- 7. Renombrar índices en conductores
ALTER INDEX idx_students_instructor RENAME TO idx_conductores_instructor;
ALTER INDEX idx_students_level RENAME TO idx_conductores_level;
ALTER INDEX idx_students_org RENAME TO idx_conductores_org;
ALTER INDEX idx_students_status RENAME TO idx_conductores_status;
