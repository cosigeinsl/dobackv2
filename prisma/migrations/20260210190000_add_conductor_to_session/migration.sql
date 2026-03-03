-- Fase 3: Asignar conductor a sesión
-- Añade conductorId (nullable) a Session para vincular sesión con conductor de formación

ALTER TABLE "Session" ADD COLUMN IF NOT EXISTS "conductorId" UUID REFERENCES conductores(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS "idx_session_conductor" ON "Session"("conductorId");
