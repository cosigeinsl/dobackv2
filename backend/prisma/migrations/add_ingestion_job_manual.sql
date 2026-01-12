-- Migración manual para crear tabla IngestionJob
-- Ejecutar este SQL directamente en PostgreSQL

-- Crear enum IngestionJobStatus si no existe
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'IngestionJobStatus') THEN
        CREATE TYPE "IngestionJobStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');
    END IF;
END $$;

-- Agregar FIRE_TRUCK al enum VehicleType si no existe
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_enum 
        WHERE enumlabel = 'FIRE_TRUCK' 
        AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'VehicleType')
    ) THEN
        ALTER TYPE "VehicleType" ADD VALUE 'FIRE_TRUCK';
    END IF;
END $$;

-- Crear tabla IngestionJob
CREATE TABLE IF NOT EXISTS "IngestionJob" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "vehicleId" TEXT,
    "filePath" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileType" "ProcessingFileType" NOT NULL,
    "fileHash" TEXT NOT NULL,
    "status" "IngestionJobStatus" NOT NULL DEFAULT 'PENDING',
    "priority" INTEGER NOT NULL DEFAULT 0,
    "sessionIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "errorMessage" TEXT,
    "errorDetails" JSONB,
    "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "processedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IngestionJob_pkey" PRIMARY KEY ("id")
);

-- Crear índices
CREATE INDEX IF NOT EXISTS "IngestionJob_status_priority_idx" ON "IngestionJob"("status", "priority");
CREATE INDEX IF NOT EXISTS "IngestionJob_organizationId_detectedAt_idx" ON "IngestionJob"("organizationId", "detectedAt");
CREATE INDEX IF NOT EXISTS "IngestionJob_vehicleId_idx" ON "IngestionJob"("vehicleId");
CREATE INDEX IF NOT EXISTS "IngestionJob_status_idx" ON "IngestionJob"("status");

-- Crear constraint único
CREATE UNIQUE INDEX IF NOT EXISTS "IngestionJob_fileHash_organizationId_key" ON "IngestionJob"("fileHash", "organizationId");

-- Agregar foreign keys
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'IngestionJob_organizationId_fkey'
    ) THEN
        ALTER TABLE "IngestionJob" 
        ADD CONSTRAINT "IngestionJob_organizationId_fkey" 
        FOREIGN KEY ("organizationId") 
        REFERENCES "Organization"("id") 
        ON DELETE CASCADE 
        ON UPDATE CASCADE;
    END IF;
END $$;

DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'IngestionJob_vehicleId_fkey'
    ) THEN
        ALTER TABLE "IngestionJob" 
        ADD CONSTRAINT "IngestionJob_vehicleId_fkey" 
        FOREIGN KEY ("vehicleId") 
        REFERENCES "Vehicle"("id") 
        ON DELETE SET NULL 
        ON UPDATE CASCADE;
    END IF;
END $$;

