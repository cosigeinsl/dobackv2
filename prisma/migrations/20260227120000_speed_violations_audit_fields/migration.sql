-- Campos de auditoría para violaciones de velocidad (episodios, confianza, segmento OSM)
-- docs/speed-violations-regeneration.md
ALTER TABLE speed_violations
  ADD COLUMN IF NOT EXISTS "reviewStatus" VARCHAR(20),
  ADD COLUMN IF NOT EXISTS "confidenceScore" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "startTime" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "endTime" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "osmWayId" BIGINT;

COMMENT ON COLUMN speed_violations."reviewStatus" IS 'EVALUABLE | DUDOSA | DESCARTADA - para filtrar en UI';
COMMENT ON COLUMN speed_violations."confidenceScore" IS '0-1, calculado por computeConfidenceAndReview';
COMMENT ON COLUMN speed_violations."osmWayId" IS 'OSM way_id del segmento (Valhalla edge) para auditoría';
