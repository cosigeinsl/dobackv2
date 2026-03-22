-- AlterTable: Añadir campos para episodios y auditoría (docs/speed-limits-policy.md)
-- NOTA: Esta migración es un draft supersedido por 20260227120400_speed_violations_audit_fields
-- que añade los mismos campos (reviewStatus, confidenceScore, startTime, endTime) con IF NOT EXISTS
-- y además añade osmWayId. Esta migración fue retenida por compatibilidad con DBs que ya la
-- tenían aplicada antes que la 120400.
-- segmentId: no está en schema.prisma (ver comentario en 20260303160000_sync_production_schema)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='speed_violations' AND column_name='reviewStatus') THEN
        ALTER TABLE "speed_violations" ADD COLUMN "reviewStatus" TEXT;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='speed_violations' AND column_name='confidenceScore') THEN
        ALTER TABLE "speed_violations" ADD COLUMN "confidenceScore" DOUBLE PRECISION;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='speed_violations' AND column_name='segmentId') THEN
        ALTER TABLE "speed_violations" ADD COLUMN "segmentId" TEXT;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='speed_violations' AND column_name='startTime') THEN
        ALTER TABLE "speed_violations" ADD COLUMN "startTime" TIMESTAMPTZ(6);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='speed_violations' AND column_name='endTime') THEN
        ALTER TABLE "speed_violations" ADD COLUMN "endTime" TIMESTAMPTZ(6);
    END IF;
END $$;
