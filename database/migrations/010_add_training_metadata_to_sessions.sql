-- Migración 010: Añadir training_metadata a sessions
-- Fecha: 2026-01-13
-- Fase 6: Training Metadata
--
-- Descripción:
-- Añade campo JSON training_metadata a la tabla Session para almacenar
-- información de formación de conductores

-- Añadir columna training_metadata
ALTER TABLE "Session" 
ADD COLUMN IF NOT EXISTS "trainingMetadata" JSONB;

-- Comentar columna
COMMENT ON COLUMN "Session"."trainingMetadata" IS 'Metadata de formación del conductor: perfil, evaluación, notas, objetivos';

-- Crear índice GIN para búsquedas eficientes en JSON
CREATE INDEX IF NOT EXISTS idx_session_training_metadata 
ON "Session" USING GIN ("trainingMetadata");

-- Ejemplo de estructura JSON esperada:
-- {
--   "driverProfile": "novice" | "intermediate" | "expert",
--   "isTrainingSession": true,
--   "instructorId": "uuid",
--   "trainingNotes": "Observaciones del instructor",
--   "trainingObjectives": ["Mejorar giros", "Reducir eventos"],
--   "evaluated": false,
--   "evaluationId": "uuid" (si evaluated = true)
-- }
