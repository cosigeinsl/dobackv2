-- Garantizar un solo config "default" (trainingRouteId IS NULL) por organización.
-- Eliminar duplicados manteniendo el más reciente (updatedAt) por org.
DELETE FROM "TrainingExamConfig"
WHERE "trainingRouteId" IS NULL
  AND id NOT IN (
    SELECT id FROM (
      SELECT DISTINCT ON ("organizationId") id
      FROM "TrainingExamConfig"
      WHERE "trainingRouteId" IS NULL
      ORDER BY "organizationId", "updatedAt" DESC
    ) kept
  );

-- Índice parcial: solo una fila por org cuando trainingRouteId es NULL (config default)
CREATE UNIQUE INDEX IF NOT EXISTS "TrainingExamConfig_org_default_unique"
  ON "TrainingExamConfig"("organizationId")
  WHERE "trainingRouteId" IS NULL;
