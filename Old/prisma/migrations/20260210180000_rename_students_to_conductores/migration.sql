-- Renombrar students → conductores (plan formación). Idempotente: no borra datos.
-- Nota: idx_student_exercises_student nunca existió en init; se crea idx_conductor_exercises_conductor en conductor_id.

-- 1. Tabla principal
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'students') THEN
    ALTER TABLE students RENAME TO conductores;
  END IF;
END $$;

-- 2. student_badges → conductor_badges
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'student_badges') THEN
    ALTER TABLE student_badges RENAME TO conductor_badges;
    ALTER TABLE conductor_badges RENAME COLUMN student_id TO conductor_id;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_student_badges_student') THEN
    ALTER INDEX idx_student_badges_student RENAME TO idx_conductor_badges_conductor;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'student_badges_unique') THEN
    ALTER INDEX student_badges_unique RENAME TO conductor_badges_unique;
  END IF;
END $$;

-- 3. student_progress → conductor_progress
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'student_progress') THEN
    ALTER TABLE student_progress RENAME TO conductor_progress;
    ALTER TABLE conductor_progress RENAME COLUMN student_id TO conductor_id;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_student_progress_student') THEN
    ALTER INDEX idx_student_progress_student RENAME TO idx_conductor_progress_conductor;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'student_progress_unique') THEN
    ALTER INDEX student_progress_unique RENAME TO conductor_progress_unique;
  END IF;
END $$;

-- 4. student_exercises → conductor_exercises
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'student_exercises') THEN
    ALTER TABLE student_exercises RENAME TO conductor_exercises;
    ALTER TABLE conductor_exercises RENAME COLUMN student_id TO conductor_id;
    ALTER TABLE conductor_exercises RENAME COLUMN student_name TO conductor_name;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_student_exercises_case') THEN
    ALTER INDEX idx_student_exercises_case RENAME TO idx_conductor_exercises_case;
  END IF;
END $$;
-- Índice por conductor_id: el nombre idx_student_exercises_student no existía en el esquema inicial
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_student_exercises_student') THEN
    ALTER INDEX idx_student_exercises_student RENAME TO idx_conductor_exercises_conductor;
  ELSIF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'conductor_exercises')
    AND NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_conductor_exercises_conductor') THEN
    CREATE INDEX idx_conductor_exercises_conductor ON conductor_exercises (conductor_id);
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_student_exercises_org') THEN
    ALTER INDEX idx_student_exercises_org RENAME TO idx_conductor_exercises_org;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_student_exercises_status') THEN
    ALTER INDEX idx_student_exercises_status RENAME TO idx_conductor_exercises_status;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_student_exercises_submitted') THEN
    ALTER INDEX idx_student_exercises_submitted RENAME TO idx_conductor_exercises_submitted;
  END IF;
END $$;

-- 5. evaluations
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'evaluations' AND column_name = 'student_id') THEN
    ALTER TABLE evaluations RENAME COLUMN student_id TO conductor_id;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'evaluations' AND column_name = 'student_name') THEN
    ALTER TABLE evaluations RENAME COLUMN student_name TO conductor_name;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_evaluations_student') THEN
    ALTER INDEX idx_evaluations_student RENAME TO idx_evaluations_conductor;
  END IF;
END $$;

-- 6. Índices en conductores (antes students)
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_students_instructor') THEN
    ALTER INDEX idx_students_instructor RENAME TO idx_conductores_instructor;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_students_level') THEN
    ALTER INDEX idx_students_level RENAME TO idx_conductores_level;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_students_org') THEN
    ALTER INDEX idx_students_org RENAME TO idx_conductores_org;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_students_status') THEN
    ALTER INDEX idx_students_status RENAME TO idx_conductores_status;
  END IF;
END $$;
