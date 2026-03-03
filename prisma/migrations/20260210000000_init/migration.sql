-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- PostGIS extension (required for geometry type)
CREATE EXTENSION IF NOT EXISTS postgis;

-- CreateEnum
CREATE TYPE "public"."AlertSeverity" AS ENUM ('INFO', 'WARNING', 'ERROR', 'CRITICAL');

-- CreateEnum
CREATE TYPE "public"."AlertStatus" AS ENUM ('PENDING', 'NOTIFIED', 'ACKNOWLEDGED', 'RESOLVED', 'IGNORED');

-- CreateEnum
CREATE TYPE "public"."EventConditionOperator" AS ENUM ('EQUALS', 'NOT_EQUALS', 'GREATER_THAN', 'LESS_THAN', 'GREATER_EQUALS', 'LESS_EQUALS', 'BETWEEN', 'IN_RANGE');

-- CreateEnum
CREATE TYPE "public"."EventConditionType" AS ENUM ('STABILITY', 'CAN', 'GPS', 'COMBINED');

-- CreateEnum
CREATE TYPE "public"."EventLogicOperator" AS ENUM ('AND', 'OR');

-- CreateEnum
CREATE TYPE "public"."EventSeverity" AS ENUM ('GRAVE', 'MODERADA', 'LEVE');

-- CreateEnum
CREATE TYPE "public"."EventStatus" AS ENUM ('ACTIVE', 'ACKNOWLEDGED', 'RESOLVED', 'EXPIRED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "public"."EventType" AS ENUM ('STABILITY', 'CAN', 'COMBINED', 'GPS', 'SYSTEM', 'MAINTENANCE', 'CUSTOM');

-- CreateEnum
CREATE TYPE "public"."GeofenceEventStatus" AS ENUM ('ACTIVE', 'PROCESSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "public"."GeofenceEventType" AS ENUM ('ENTER', 'EXIT', 'INSIDE', 'OUTSIDE');

-- CreateEnum
CREATE TYPE "public"."GeofenceMode" AS ENUM ('CAR', 'FOOT', 'BIKE', 'ALL');

-- CreateEnum
CREATE TYPE "public"."GeofenceType" AS ENUM ('POLYGON', 'CIRCLE', 'RECTANGLE');

-- CreateEnum
CREATE TYPE "public"."IngestionJobStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "public"."MaintenancePriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "public"."MaintenanceStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "public"."MaintenanceType" AS ENUM ('PREVENTIVE', 'CORRECTIVE', 'PREDICTIVE');

-- CreateEnum
CREATE TYPE "public"."NotificationChannel" AS ENUM ('EMAIL', 'PUSH', 'IN_APP', 'SMS');

-- CreateEnum
CREATE TYPE "public"."NotificationStatus" AS ENUM ('PENDING', 'SENT', 'DELIVERED', 'READ', 'FAILED');

-- CreateEnum
CREATE TYPE "public"."NotificationType" AS ENUM ('EVENT', 'SYSTEM', 'MAINTENANCE', 'ALERT');

-- CreateEnum
CREATE TYPE "public"."ProcessingFileType" AS ENUM ('CAN', 'ESTABILIDAD', 'GPS', 'ROTATIVO');

-- CreateEnum
CREATE TYPE "public"."ProcessingStatus" AS ENUM ('STARTED', 'PROCESSING', 'COMPLETED', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "public"."ReportFormat" AS ENUM ('PDF', 'EXCEL', 'CSV', 'JSON');

-- CreateEnum
CREATE TYPE "public"."ReportFrequency" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'CUSTOM');

-- CreateEnum
CREATE TYPE "public"."ReportSchedule" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'CUSTOM');

-- CreateEnum
CREATE TYPE "public"."ReportStatus" AS ENUM ('PENDING', 'READY', 'FAILED');

-- CreateEnum
CREATE TYPE "public"."ReportType" AS ENUM ('STABILITY', 'CAN_GPS', 'AI', 'EVENT', 'COMPARATIVE', 'TRENDS', 'MAINTENANCE');

-- CreateEnum
CREATE TYPE "public"."SessionStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'CANCELLED', 'ERROR', 'PAUSED');

-- CreateEnum
CREATE TYPE "public"."SessionType" AS ENUM ('ROUTINE', 'MAINTENANCE', 'EMERGENCY', 'TEST', 'TRAINING');

-- CreateEnum
CREATE TYPE "public"."UserRole" AS ENUM ('ADMIN', 'MANAGER', 'OPERATOR', 'VIEWER');

-- CreateEnum
CREATE TYPE "public"."VehicleStatus" AS ENUM ('ACTIVE', 'MAINTENANCE', 'INACTIVE', 'REPAIR');

-- CreateEnum
CREATE TYPE "public"."VehicleType" AS ENUM ('TRUCK', 'VAN', 'CAR', 'BUS', 'MOTORCYCLE', 'OTHER', 'ESCALA', 'BRP', 'FORESTAL', 'FIRE_TRUCK');

-- CreateTable
CREATE TABLE "public"."AccionDisparada" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "ejecucionId" TEXT NOT NULL,
    "tipoAccion" TEXT NOT NULL,
    "resultado" TEXT NOT NULL,
    "ejecutadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccionDisparada_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."AdvancedVehicleKPI" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "vehicleId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,
    "tiempoEnParque" INTEGER NOT NULL DEFAULT 0,
    "tiempoEnTaller" INTEGER NOT NULL DEFAULT 0,
    "tiempoFueraParque" INTEGER NOT NULL DEFAULT 0,
    "tiempoEnZonaSensible" INTEGER NOT NULL DEFAULT 0,
    "tiempoEnParqueConRotativo" INTEGER NOT NULL DEFAULT 0,
    "tiempoEnParqueSinRotativo" INTEGER NOT NULL DEFAULT 0,
    "tiempoFueraParqueConRotativo" INTEGER NOT NULL DEFAULT 0,
    "tiempoFueraParqueSinRotativo" INTEGER NOT NULL DEFAULT 0,
    "tiempoEnTallerConRotativo" INTEGER NOT NULL DEFAULT 0,
    "tiempoEnTallerSinRotativo" INTEGER NOT NULL DEFAULT 0,
    "eventosCriticos" INTEGER NOT NULL DEFAULT 0,
    "eventosPeligrosos" INTEGER NOT NULL DEFAULT 0,
    "eventosModerados" INTEGER NOT NULL DEFAULT 0,
    "eventosLeves" INTEGER NOT NULL DEFAULT 0,
    "eventosCriticosEnParque" INTEGER NOT NULL DEFAULT 0,
    "eventosCriticosFueraParque" INTEGER NOT NULL DEFAULT 0,
    "eventosCriticosEnTaller" INTEGER NOT NULL DEFAULT 0,
    "eventosPeligrososEnParque" INTEGER NOT NULL DEFAULT 0,
    "eventosPeligrososFueraParque" INTEGER NOT NULL DEFAULT 0,
    "eventosPeligrososEnTaller" INTEGER NOT NULL DEFAULT 0,
    "tiempoExcediendoVelocidad" INTEGER NOT NULL DEFAULT 0,
    "tiempoExcediendoVelocidadEnParque" INTEGER NOT NULL DEFAULT 0,
    "tiempoExcediendoVelocidadFueraParque" INTEGER NOT NULL DEFAULT 0,
    "tiempoExcediendoVelocidadEnTaller" INTEGER NOT NULL DEFAULT 0,
    "maxVelocidadAlcanzada" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "velocidadPromedio" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "excesosVelocidadLeves" INTEGER NOT NULL DEFAULT 0,
    "excesosVelocidadModerados" INTEGER NOT NULL DEFAULT 0,
    "excesosVelocidadGraves" INTEGER NOT NULL DEFAULT 0,
    "excesosVelocidadMuyGraves" INTEGER NOT NULL DEFAULT 0,
    "totalPuntosGPS" INTEGER NOT NULL DEFAULT 0,
    "totalTiempo" INTEGER NOT NULL DEFAULT 0,
    "distanciaRecorrida" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "tiempoEnMovimiento" INTEGER NOT NULL DEFAULT 0,
    "tiempoDetenido" INTEGER NOT NULL DEFAULT 0,
    "clave2Minutes" INTEGER NOT NULL DEFAULT 0,
    "clave5Minutes" INTEGER NOT NULL DEFAULT 0,
    "outOfParkMinutes" INTEGER NOT NULL DEFAULT 0,
    "timeInWorkshop" INTEGER NOT NULL DEFAULT 0,
    "eventsHigh" INTEGER NOT NULL DEFAULT 0,
    "eventsModerate" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "calculatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isValid" BOOLEAN NOT NULL DEFAULT true,
    "calculationVersion" TEXT NOT NULL DEFAULT '1.0',

    CONSTRAINT "AdvancedVehicleKPI_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ArchivoSubido" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "nombre" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "sessionId" TEXT,
    "vehiculoId" TEXT,
    "fechaSubida" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "errores" TEXT,
    "extraMetadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lineasTotales" INTEGER DEFAULT 0,
    "lineasValidas" INTEGER DEFAULT 0,
    "lineasInvalidas" INTEGER DEFAULT 0,
    "porcentajeValido" DOUBLE PRECISION DEFAULT 0.0,
    "problemasDetectados" JSONB DEFAULT '[]',

    CONSTRAINT "ArchivoSubido_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."CanMeasurement" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "timestamp" TIMESTAMP(3) NOT NULL,
    "engineRpm" DOUBLE PRECISION NOT NULL,
    "vehicleSpeed" DOUBLE PRECISION NOT NULL,
    "fuelSystemStatus" DOUBLE PRECISION NOT NULL,
    "sessionId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "temperature" DOUBLE PRECISION,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "absActive" BOOLEAN,
    "brakePressure" DOUBLE PRECISION,
    "espActive" BOOLEAN,
    "gearPosition" INTEGER,
    "steeringAngle" DOUBLE PRECISION,
    "throttlePosition" DOUBLE PRECISION,

    CONSTRAINT "CanMeasurement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."DailyProcessingReport" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "processingDate" TIMESTAMP(3) NOT NULL,
    "totalVehicles" INTEGER NOT NULL,
    "successfulVehicles" INTEGER NOT NULL,
    "failedVehicles" INTEGER NOT NULL,
    "totalDataPoints" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DailyProcessingReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."DataQualityMetrics" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "sessionId" TEXT NOT NULL,
    "gpsTotal" INTEGER NOT NULL DEFAULT 0,
    "gpsValidas" INTEGER NOT NULL DEFAULT 0,
    "gpsSinSenal" INTEGER NOT NULL DEFAULT 0,
    "gpsInterpoladas" INTEGER NOT NULL DEFAULT 0,
    "porcentajeGPSValido" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "estabilidadTotal" INTEGER NOT NULL DEFAULT 0,
    "estabilidadValidas" INTEGER NOT NULL DEFAULT 0,
    "rotativoTotal" INTEGER NOT NULL DEFAULT 0,
    "rotativoValidas" INTEGER NOT NULL DEFAULT 0,
    "problemas" JSONB DEFAULT '[]',
    "createdAt" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DataQualityMetrics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Evidence" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "sessionId" TEXT NOT NULL,
    "gpsMeasurementId" TEXT,
    "stabilityMeasurementId" TEXT,
    "eventId" TEXT,
    "type" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "method" TEXT NOT NULL,
    "source" JSONB,
    "validated" JSONB,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Lens" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "version" TEXT NOT NULL DEFAULT '1.0',
    "description" TEXT,
    "config" JSONB NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "organizationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."AuditLog" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "decision" TEXT NOT NULL,
    "who" TEXT,
    "when" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "what" JSONB NOT NULL,
    "why" TEXT,
    "confidence" DOUBLE PRECISION,
    "organizationId" TEXT,
    "sessionId" TEXT,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."EjecucionEvento" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "eventId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "sessionId" TEXT,
    "triggeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "data" JSONB NOT NULL,
    "displayData" JSONB NOT NULL,
    "location" JSONB,
    "status" "public"."EventStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EjecucionEvento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Event" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "type" "public"."EventType" NOT NULL,
    "status" "public"."EventStatus" NOT NULL,
    "organizationId" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL,
    "data" JSONB NOT NULL,
    "displayData" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "confidence" DOUBLE PRECISION,
    "source" TEXT,
    "zoneId" TEXT,
    "parkId" TEXT,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."EventCondition" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "eventId" TEXT NOT NULL,
    "type" "public"."EventConditionType" NOT NULL,
    "variable" TEXT NOT NULL,
    "operator" "public"."EventConditionOperator" NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "value2" DOUBLE PRECISION,
    "unit" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventCondition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."EventVehicle" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "eventId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventVehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."EventoVariableVisible" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "eventoId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "orden" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventoVariableVisible_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."FileState" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "fileName" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "fileHash" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "fileType" TEXT NOT NULL,
    "processingStatus" TEXT NOT NULL,
    "decodedStatus" TEXT,
    "dataPointsCount" INTEGER,
    "lastProcessedAt" TIMESTAMP(3),
    "processingErrors" TEXT[],
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FileState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."GeocodeCache" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "latitude" DECIMAL(8,4) NOT NULL,
    "longitude" DECIMAL(9,4) NOT NULL,
    "address" TEXT NOT NULL,
    "provider" VARCHAR(50) DEFAULT 'nominatim',
    "quality" VARCHAR(20),
    "createdAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GeocodeCache_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Geofence" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "externalId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "tag" TEXT,
    "type" "public"."GeofenceType" NOT NULL DEFAULT 'POLYGON',
    "mode" "public"."GeofenceMode" NOT NULL DEFAULT 'CAR',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "live" BOOLEAN NOT NULL DEFAULT true,
    "geometry" JSONB NOT NULL,
    "geometryCenter" JSONB,
    "geometryRadius" DOUBLE PRECISION,
    "disallowedPrecedingTagSubstrings" JSONB,
    "ip" JSONB,
    "organizationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "geometry_postgis" geometry,

    CONSTRAINT "Geofence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."GeofenceEvent" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "geofenceId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "sessionId" TEXT,
    "type" "public"."GeofenceEventType" NOT NULL,
    "status" "public"."GeofenceEventStatus" NOT NULL DEFAULT 'ACTIVE',
    "timestamp" TIMESTAMP(3) NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "speed" DOUBLE PRECISION,
    "heading" DOUBLE PRECISION,
    "data" JSONB,
    "processed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GeofenceEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."GeofenceRule" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "organizationId" TEXT NOT NULL,
    "zoneId" TEXT,
    "parkId" TEXT,
    "conditions" JSONB NOT NULL DEFAULT '[]',
    "actions" JSONB NOT NULL DEFAULT '[]',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "priority" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GeofenceRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."GeofenceVehicleState" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "vehicleId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "geofenceId" TEXT,
    "currentZones" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "currentParks" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lastUpdate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ruleStates" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GeofenceVehicleState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."GestorDeEvento" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "description" TEXT,
    "type" "public"."EventType" NOT NULL,
    "status" "public"."EventStatus" NOT NULL DEFAULT 'ACTIVE',
    "isPredefined" BOOLEAN NOT NULL DEFAULT false,
    "logicOperator" "public"."EventLogicOperator" NOT NULL DEFAULT 'AND',
    "timeWindowStart" TIMESTAMP(3),
    "timeWindowEnd" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" TEXT NOT NULL DEFAULT '1.0.0',
    "autoEvaluate" BOOLEAN NOT NULL DEFAULT false,
    "organizationId" VARCHAR(255) NOT NULL,

    CONSTRAINT "GestorDeEvento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."GestorDeEventoVehicle" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "gestorDeEventoId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GestorDeEventoVehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."GpsMeasurement" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "altitude" DOUBLE PRECISION NOT NULL,
    "speed" DOUBLE PRECISION NOT NULL,
    "satellites" INTEGER NOT NULL,
    "quality" TEXT,
    "sessionId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "hdop" DOUBLE PRECISION,
    "timestamp" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "fix" TEXT,
    "heading" DOUBLE PRECISION,
    "accuracy" DOUBLE PRECISION,
    "confidence" DOUBLE PRECISION,
    "geog" geography,

    CONSTRAINT "GpsMeasurement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."InformeGenerado" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "userId" TEXT NOT NULL,
    "sessionId" TEXT,
    "vehicleId" TEXT,
    "sugerenciaIAId" TEXT,
    "ejecucionEventoId" TEXT,
    "tipo" "public"."ReportType" NOT NULL,
    "formato" "public"."ReportFormat" NOT NULL,
    "urlPdf" TEXT NOT NULL,
    "generadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InformeGenerado_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."IngestionJob" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "vehicleId" TEXT,
    "filePath" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileType" "public"."ProcessingFileType" NOT NULL,
    "fileHash" TEXT NOT NULL,
    "status" "public"."IngestionJobStatus" NOT NULL DEFAULT 'PENDING',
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

-- CreateTable
CREATE TABLE "public"."LogAuditoria" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "details" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LogAuditoria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."MaintenanceRecord" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "vehicleId" TEXT NOT NULL,
    "userId" TEXT,
    "tipo" "public"."MaintenanceType" NOT NULL,
    "descripcion" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "kilometraje" DOUBLE PRECISION,
    "costo" DOUBLE PRECISION,
    "estado" "public"."MaintenanceStatus" NOT NULL DEFAULT 'PENDING',
    "prioridad" "public"."MaintenancePriority" NOT NULL DEFAULT 'MEDIUM',
    "notas" TEXT,
    "partes" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MaintenanceRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."MaintenanceSchedule" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "vehicleId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "interval" TEXT NOT NULL,
    "intervalValue" INTEGER NOT NULL DEFAULT 1,
    "lastPerformed" TIMESTAMP(3),
    "nextDue" TIMESTAMP(3) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "description" TEXT,
    "department" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MaintenanceSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."MissingFileAlert" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "expectedFiles" TEXT[] DEFAULT ARRAY['CAN', 'ESTABILIDAD', 'GPS', 'ROTATIVO']::TEXT[],
    "missingFiles" TEXT[],
    "uploadedFiles" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "public"."AlertStatus" NOT NULL DEFAULT 'PENDING',
    "severity" "public"."AlertSeverity" NOT NULL,
    "notifiedAt" TIMESTAMP(3),
    "notifiedUsers" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "resolvedAt" TIMESTAMP(3),
    "resolvedBy" TEXT,
    "resolutionNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MissingFileAlert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Alert" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "type" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "vehicleId" TEXT,
    "vehicleName" TEXT,
    "location" JSONB,
    "organizationId" TEXT NOT NULL,
    "acknowledged" BOOLEAN NOT NULL DEFAULT false,
    "acknowledgedBy" TEXT,
    "acknowledgedAt" TIMESTAMP(3),
    "escalationLevel" INTEGER NOT NULL DEFAULT 0,
    "autoResolved" BOOLEAN NOT NULL DEFAULT false,
    "resolvedAt" TIMESTAMP(3),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."AlertRule" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "description" TEXT,
    "type" TEXT NOT NULL,
    "conditions" JSONB NOT NULL,
    "severity" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "organizationId" TEXT NOT NULL,
    "escalationConfig" JSONB,
    "notificationConfig" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AlertRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Notification" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "userId" TEXT NOT NULL,
    "type" "public"."NotificationType" NOT NULL,
    "channel" "public"."NotificationChannel" NOT NULL,
    "message" TEXT NOT NULL,
    "status" "public"."NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "sentAt" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."OperationalKey" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "sessionId" TEXT NOT NULL,
    "keyType" INTEGER NOT NULL,
    "startTime" TIMESTAMPTZ(6) NOT NULL,
    "endTime" TIMESTAMPTZ(6),
    "duration" INTEGER,
    "startLat" DOUBLE PRECISION,
    "startLon" DOUBLE PRECISION,
    "endLat" DOUBLE PRECISION,
    "endLon" DOUBLE PRECISION,
    "rotativoState" BOOLEAN,
    "geofenceId" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "geofenceName" TEXT,
    "keyTypeName" VARCHAR(20),

    CONSTRAINT "OperationalKey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Organization" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "apiKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."KnowledgeDocument" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "mimeType" TEXT DEFAULT 'application/pdf',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KnowledgeDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."OrganizationConfig" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "reportSchedule" "public"."ReportSchedule" NOT NULL DEFAULT 'MONTHLY',
    "notificationSettings" JSONB NOT NULL,
    "stabilityThresholds" JSONB NOT NULL,
    "telemetryThresholds" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "automatedReportsEnabled" BOOLEAN NOT NULL DEFAULT false,
    "automatedReportsFrequency" TEXT,
    "automatedReportsLastSent" TIMESTAMP(3),
    "automatedReportsRecipients" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "OrganizationConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Park" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "geometry" JSONB NOT NULL,
    "organizationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "geometry_postgis" TEXT,

    CONSTRAINT "Park_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ParkKPI" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "parkId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "totalClave2" INTEGER NOT NULL,
    "totalClave5" INTEGER NOT NULL,
    "totalEventsHigh" INTEGER NOT NULL,
    "totalEventsModerate" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ParkKPI_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ProcessingEvent" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "fileName" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "fileType" "public"."ProcessingFileType" NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "status" "public"."ProcessingStatus" NOT NULL,
    "dataPointsProcessed" INTEGER,
    "processingTime" INTEGER,
    "errorMessage" TEXT,
    "errorCode" TEXT,
    "metadata" JSONB,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProcessingEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ProcessingLog" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "sessionId" TEXT NOT NULL,
    "parserVersion" INTEGER NOT NULL DEFAULT 2,
    "processingVersion" TEXT NOT NULL DEFAULT '1.0',
    "configVersion" TEXT NOT NULL DEFAULT '1.0',
    "status" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "durationMs" INTEGER,
    "measurementsProcessed" INTEGER NOT NULL DEFAULT 0,
    "eventsGenerated" INTEGER NOT NULL DEFAULT 0,
    "filesCount" INTEGER NOT NULL DEFAULT 0,
    "hasGpsGeometry" BOOLEAN NOT NULL DEFAULT false,
    "hasStabilityEvents" BOOLEAN NOT NULL DEFAULT false,
    "physicsValidationPassed" BOOLEAN NOT NULL DEFAULT false,
    "errorMessage" TEXT,
    "warnings" JSONB DEFAULT '[]',
    "metadata" JSONB DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProcessingLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ProcessingReport" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "userId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "reportType" TEXT NOT NULL,
    "totalFiles" INTEGER NOT NULL,
    "totalSessions" INTEGER NOT NULL,
    "totalOmitted" INTEGER NOT NULL,
    "startTime" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endTime" TIMESTAMP(3),
    "duration" INTEGER,
    "status" TEXT NOT NULL,
    "reportData" JSONB NOT NULL,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProcessingReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."QualityReport" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "date" TIMESTAMP(3) NOT NULL,
    "metrics" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QualityReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."RealtimePosition" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "vehicleId" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lon" DOUBLE PRECISION NOT NULL,
    "alt" DOUBLE PRECISION,
    "speed" DOUBLE PRECISION,
    "hdop" DOUBLE PRECISION,
    "source" TEXT NOT NULL,

    CONSTRAINT "RealtimePosition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Report" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "filePath" TEXT,
    "sizeBytes" INTEGER,
    "params" JSONB NOT NULL,
    "status" "public"."ReportStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "sha256" TEXT,

    CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."RotativoMeasurement" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "sessionId" TEXT NOT NULL,
    "timestamp" TIMESTAMP(6) NOT NULL,
    "state" TEXT NOT NULL,
    "createdAt" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "key" INTEGER,

    CONSTRAINT "RotativoMeasurement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ScheduledReport" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "userId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "frequency" "public"."ReportFrequency" NOT NULL,
    "dayOfWeek" INTEGER,
    "dayOfMonth" INTEGER,
    "timeOfDay" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Europe/Madrid',
    "filters" JSONB NOT NULL,
    "reportType" "public"."ReportType" NOT NULL,
    "format" "public"."ReportFormat" NOT NULL,
    "recipients" TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastRunAt" TIMESTAMP(3),
    "nextRunAt" TIMESTAMP(3) NOT NULL,
    "lastStatus" TEXT,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT NOT NULL,

    CONSTRAINT "ScheduledReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Session" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "vehicleId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "endTime" TIMESTAMP(3),
    "startTime" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sequence" INTEGER NOT NULL,
    "sessionNumber" INTEGER NOT NULL,
    "status" "public"."SessionStatus" NOT NULL DEFAULT 'ACTIVE',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "type" "public"."SessionType" NOT NULL DEFAULT 'ROUTINE',
    "weatherConditions" JSONB,
    "organizationId" TEXT NOT NULL,
    "parkId" TEXT,
    "zoneId" TEXT,
    "source" TEXT NOT NULL,
    "matcheddistance" DOUBLE PRECISION,
    "matchedduration" DOUBLE PRECISION,
    "matchedgeometry" TEXT,
    "matchedconfidence" DOUBLE PRECISION,
    "processingversion" VARCHAR(20) DEFAULT '1.0',
    "trainingMetadata" JSONB,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SessionProcessingReport" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "sessionId" TEXT NOT NULL,
    "filesProcessed" JSONB NOT NULL,
    "gpsMetrics" JSONB NOT NULL,
    "stabilityMetrics" JSONB NOT NULL,
    "rotativoMetrics" JSONB NOT NULL,
    "eventsDetected" JSONB NOT NULL,
    "status" TEXT NOT NULL,
    "warnings" TEXT[],
    "errors" TEXT[],
    "processingStarted" TIMESTAMP(3) NOT NULL,
    "processingEnded" TIMESTAMP(3) NOT NULL,
    "processingDuration" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SessionProcessingReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SessionUploadLog" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "sessionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "source" TEXT NOT NULL,

    CONSTRAINT "SessionUploadLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."StabilityMeasurement" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "timestamp" TIMESTAMP(3) NOT NULL,
    "ax" DOUBLE PRECISION NOT NULL,
    "ay" DOUBLE PRECISION NOT NULL,
    "az" DOUBLE PRECISION NOT NULL,
    "gx" DOUBLE PRECISION NOT NULL,
    "gy" DOUBLE PRECISION NOT NULL,
    "gz" DOUBLE PRECISION NOT NULL,
    "roll" DOUBLE PRECISION,
    "pitch" DOUBLE PRECISION,
    "yaw" DOUBLE PRECISION,
    "timeantwifi" DOUBLE PRECISION,
    "sessionId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isDRSHigh" BOOLEAN NOT NULL DEFAULT false,
    "isLTRCritical" BOOLEAN NOT NULL DEFAULT false,
    "isLateralGForceHigh" BOOLEAN NOT NULL DEFAULT false,
    "temperature" DOUBLE PRECISION,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "accmag" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "microsds" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "si" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "usciclo1" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "usciclo2" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "usciclo3" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "usciclo4" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "usciclo5" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "usciclo6" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "usciclo7" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "usciclo8" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "sif" DOUBLE PRECISION,
    "confidence" DOUBLE PRECISION,

    CONSTRAINT "StabilityMeasurement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SugerenciaIA" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "sessionId" TEXT,
    "vehicleId" TEXT,
    "tipo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "sugerencia" TEXT NOT NULL,
    "generadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SugerenciaIA_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."User" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "organizationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "role" "public"."UserRole" NOT NULL DEFAULT 'VIEWER',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "permissions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "managedParks" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lastLoginAt" TIMESTAMP(3),
    "passwordChangedAt" TIMESTAMP(3),
    "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "googleId" TEXT,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."UserConfig" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "userId" TEXT NOT NULL,
    "notificationPreferences" JSONB NOT NULL,
    "reportPreferences" JSONB NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'es',
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Vehicle" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "licensePlate" TEXT NOT NULL,
    "brand" TEXT,
    "organizationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "userId" TEXT,
    "identifier" TEXT NOT NULL,
    "type" "public"."VehicleType" NOT NULL,
    "status" "public"."VehicleStatus" NOT NULL DEFAULT 'ACTIVE',
    "parkId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Vehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."VehicleConfiguration" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "vehicleId" TEXT NOT NULL,
    "stabilityThresholds" JSONB NOT NULL,
    "telemetryThresholds" JSONB NOT NULL,
    "maintenanceSchedule" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "cgHeight" DOUBLE PRECISION DEFAULT 1.6,
    "mass" DOUBLE PRECISION DEFAULT 12000,
    "maxSpeed" DOUBLE PRECISION DEFAULT 120,
    "trackWidth" DOUBLE PRECISION DEFAULT 2.1,
    "wheelbase" DOUBLE PRECISION DEFAULT 4.5,
    "wheelbaseFrontal" DOUBLE PRECISION DEFAULT 1.1,
    "coeff" DOUBLE PRECISION,
    "alpha" DOUBLE PRECISION,
    "alphav" DOUBLE PRECISION,
    "k1" DOUBLE PRECISION DEFAULT 1.15,
    "k2" DOUBLE PRECISION DEFAULT 1.0,
    "k3" DOUBLE PRECISION DEFAULT 0.7,
    "k4" DOUBLE PRECISION DEFAULT 1.1,
    "firmwareVersion" TEXT,
    "calibrationDate" TIMESTAMP(3),

    CONSTRAINT "VehicleConfiguration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."VehicleKPI" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "vehicleId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "clave2Minutes" INTEGER NOT NULL,
    "clave5Minutes" INTEGER NOT NULL,
    "outOfParkMinutes" INTEGER NOT NULL,
    "eventsHigh" INTEGER NOT NULL,
    "eventsModerate" INTEGER NOT NULL,
    "timeInWorkshop" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VehicleKPI_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Zone" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "geometry" JSONB NOT NULL,
    "organizationId" TEXT NOT NULL,
    "parkId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "geometry_postgis" TEXT,

    CONSTRAINT "Zone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ZoneAudit" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "zoneId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changeType" TEXT NOT NULL,
    "oldValue" JSONB,
    "newValue" JSONB,

    CONSTRAINT "ZoneAudit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."application_logs" (
    "id" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "context" JSONB,
    "requestId" TEXT,
    "userId" TEXT,
    "organizationId" TEXT,
    "route" TEXT,
    "method" TEXT,
    "statusCode" INTEGER,
    "duration" INTEGER,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "application_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."case_studies" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "type" VARCHAR(50) NOT NULL,
    "tags" TEXT[],
    "score" INTEGER,
    "session_id" TEXT,
    "vehicle_id" VARCHAR(50) NOT NULL,
    "vehicle_name" VARCHAR(200),
    "event_count" INTEGER DEFAULT 0,
    "duration" INTEGER,
    "distance" DECIMAL(10,2),
    "avg_speed" DECIMAL(6,2),
    "max_speed" DECIMAL(6,2),
    "rotativo_time" INTEGER,
    "session_date" TIMESTAMP(6),
    "thumbnail_url" TEXT,
    "is_favorite" BOOLEAN DEFAULT false,
    "created_by" TEXT,
    "organization_id" TEXT,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "correct_answers" JSONB,

    CONSTRAINT "case_studies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."daily_kpi" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "vehicleId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "totalTimeInPark" INTEGER NOT NULL DEFAULT 0,
    "totalTimeInWorkshop" INTEGER NOT NULL DEFAULT 0,
    "totalTimeOperational" INTEGER NOT NULL DEFAULT 0,
    "totalDistanceKm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalEvents" INTEGER NOT NULL DEFAULT 0,
    "clave0Minutes" INTEGER NOT NULL DEFAULT 0,
    "clave1Minutes" INTEGER NOT NULL DEFAULT 0,
    "clave2Minutes" INTEGER NOT NULL DEFAULT 0,
    "clave3Minutes" INTEGER NOT NULL DEFAULT 0,
    "clave4Minutes" INTEGER NOT NULL DEFAULT 0,
    "clave5Minutes" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "daily_kpi_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."debug_overspeed" (
    "id" TEXT,
    "timestamp" TIMESTAMP(3),
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "speed_kmh" DOUBLE PRECISION,
    "limite_via" DECIMAL,
    "tiene_limite" BOOLEAN,
    "motivo" TEXT
);

-- CreateTable
CREATE TABLE "public"."error_events" (
    "id" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "stack" TEXT,
    "type" TEXT NOT NULL,
    "route" TEXT,
    "method" TEXT,
    "userId" TEXT,
    "organizationId" TEXT,
    "userAgent" TEXT,
    "ipAddress" TEXT,
    "context" JSONB,
    "firstSeen" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeen" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "count" INTEGER NOT NULL DEFAULT 1,
    "resolved" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "error_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."evaluations" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "session_id" TEXT NOT NULL,
    "instructor_id" TEXT NOT NULL,
    "student_id" TEXT,
    "student_name" VARCHAR(200),
    "score" INTEGER NOT NULL,
    "status" VARCHAR(50) NOT NULL,
    "event_count" INTEGER DEFAULT 0,
    "duration" INTEGER,
    "notes" TEXT NOT NULL,
    "rating" INTEGER,
    "strong_points" TEXT[],
    "improvement_areas" TEXT[],
    "vehicle_id" VARCHAR(50),
    "vehicle_name" VARCHAR(200),
    "session_date" TIMESTAMP(6),
    "organization_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "exercise_id" TEXT,

    CONSTRAINT "evaluations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."geofence_usage_logs" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "timestamp" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL,
    "apiCalls" INTEGER NOT NULL DEFAULT 1,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "geofence_usage_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."metric_aggregations" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "p50" DOUBLE PRECISION NOT NULL,
    "p95" DOUBLE PRECISION NOT NULL,
    "p99" DOUBLE PRECISION NOT NULL,
    "avg" DOUBLE PRECISION NOT NULL,
    "min" DOUBLE PRECISION NOT NULL,
    "max" DOUBLE PRECISION NOT NULL,
    "count" INTEGER NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT,

    CONSTRAINT "metric_aggregations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."metrics" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "type" TEXT NOT NULL,
    "labels" JSONB,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "organizationId" TEXT,

    CONSTRAINT "metrics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."operational_state_segments" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "sessionId" TEXT NOT NULL,
    "clave" INTEGER NOT NULL,
    "startTime" TIMESTAMPTZ(6) NOT NULL,
    "endTime" TIMESTAMPTZ(6) NOT NULL,
    "durationSeconds" INTEGER NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "operational_state_segments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."performance_alerts" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "threshold" DOUBLE PRECISION NOT NULL,
    "currentValue" DOUBLE PRECISION NOT NULL,
    "organizationId" TEXT,
    "acknowledged" BOOLEAN NOT NULL DEFAULT false,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "performance_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."processing_log" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "session_id" TEXT NOT NULL,
    "processing_type" VARCHAR(50) NOT NULL,
    "version" VARCHAR(20) NOT NULL,
    "started_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(6),
    "status" VARCHAR(20),
    "details" JSONB,
    "error_message" TEXT,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "processing_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."speed_limits_cache" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "lat" DECIMAL(10,8) NOT NULL,
    "lon" DECIMAL(11,8) NOT NULL,
    "geog" geography,
    "speed_limit" INTEGER NOT NULL,
    "road_type" VARCHAR(50),
    "source" VARCHAR(50) DEFAULT 'tomtom',
    "cached_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(6) DEFAULT (now() + '30 days'::interval),

    CONSTRAINT "speed_limits_cache_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."speed_limits_config" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "road_type" VARCHAR(50) NOT NULL,
    "vehicle_type" VARCHAR(50) NOT NULL,
    "speed_limit" INTEGER NOT NULL,
    "emergency_bonus" INTEGER DEFAULT 0,
    "organization_id" UUID,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "speed_limits_config_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."speed_violations" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "sessionId" TEXT NOT NULL,
    "timestamp" TIMESTAMPTZ(6) NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lon" DOUBLE PRECISION NOT NULL,
    "speed" DOUBLE PRECISION NOT NULL,
    "speedLimit" DOUBLE PRECISION NOT NULL,
    "excess" DOUBLE PRECISION NOT NULL,
    "violationType" TEXT NOT NULL,
    "roadType" TEXT NOT NULL,
    "rotativoOn" BOOLEAN NOT NULL,
    "inPark" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "vehicleId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "confidence" TEXT,
    "source" TEXT,

    CONSTRAINT "speed_violations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."stability_events" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "session_id" TEXT NOT NULL,
    "timestamp" TIMESTAMPTZ(6) NOT NULL,
    "lat" DOUBLE PRECISION,
    "lon" DOUBLE PRECISION,
    "type" TEXT NOT NULL,
    "details" JSONB,
    "rotativoState" INTEGER,
    "speed" DOUBLE PRECISION,
    "severity" VARCHAR(20) DEFAULT 'LEVE',
    "confidence" DOUBLE PRECISION,
    "keyType" INTEGER,
    "interpolatedGPS" BOOLEAN DEFAULT false,
    "turn_direction" VARCHAR(10),
    "lateral_accel" DOUBLE PRECISION,
    "longitudinal_accel" DOUBLE PRECISION,
    "vertical_accel" DOUBLE PRECISION,
    "angular_velocity" DOUBLE PRECISION,
    "geog" geography,
    "dedupeKey" TEXT,
    "lensId" TEXT,

    CONSTRAINT "stability_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."student_badges" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "student_id" UUID NOT NULL,
    "badge_code" VARCHAR(50) NOT NULL,
    "badge_name" VARCHAR(100) NOT NULL,
    "badge_description" TEXT,
    "badge_icon" VARCHAR(50),
    "badge_category" VARCHAR(50),
    "earned_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "session_id" TEXT,

    CONSTRAINT "student_badges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."student_exercises" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "case_study_id" TEXT NOT NULL,
    "student_id" TEXT,
    "student_name" VARCHAR(200),
    "identified_events" TEXT[],
    "identified_issues" TEXT[],
    "status" VARCHAR(50) DEFAULT 'pending',
    "organization_id" TEXT NOT NULL,
    "submitted_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" TIMESTAMP(6),
    "reviewed_by" TEXT,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_exercises_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."student_progress" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "student_id" UUID NOT NULL,
    "total_hours" DECIMAL(8,2) DEFAULT 0,
    "total_km" DECIMAL(10,2) DEFAULT 0,
    "total_sessions" INTEGER DEFAULT 0,
    "total_evaluations" INTEGER DEFAULT 0,
    "average_score" DECIMAL(5,2),
    "best_score" INTEGER,
    "worst_score" INTEGER,
    "last_score" INTEGER,
    "approved_sessions" INTEGER DEFAULT 0,
    "failed_sessions" INTEGER DEFAULT 0,
    "improvement_rate" DECIMAL(5,2),
    "xp_points" INTEGER DEFAULT 0,
    "badges" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "first_session_date" TIMESTAMP(6),
    "last_session_date" TIMESTAMP(6),
    "updated_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."students" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(200) NOT NULL,
    "email" VARCHAR(200),
    "phone" VARCHAR(50),
    "dni" VARCHAR(20),
    "license_type" VARCHAR(50),
    "license_number" VARCHAR(50),
    "license_expiry" DATE,
    "status" VARCHAR(50) DEFAULT 'activo',
    "level" VARCHAR(50) DEFAULT 'novato',
    "notes" TEXT,
    "photo_url" TEXT,
    "organization_id" TEXT NOT NULL,
    "instructor_id" TEXT,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."web_vitals" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "route" TEXT,
    "userId" TEXT,
    "organizationId" TEXT,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "web_vitals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AdvancedVehicleKPI_calculatedAt_idx" ON "public"."AdvancedVehicleKPI"("calculatedAt");

-- CreateIndex
CREATE INDEX "AdvancedVehicleKPI_date_idx" ON "public"."AdvancedVehicleKPI"("date");

-- CreateIndex
CREATE INDEX "AdvancedVehicleKPI_organizationId_date_idx" ON "public"."AdvancedVehicleKPI"("organizationId", "date");

-- CreateIndex
CREATE INDEX "AdvancedVehicleKPI_vehicleId_date_idx" ON "public"."AdvancedVehicleKPI"("vehicleId", "date");

-- CreateIndex
CREATE INDEX "idx_adv_kpi_org_vehicle_date" ON "public"."AdvancedVehicleKPI"("organizationId", "vehicleId", "date" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "AdvancedVehicleKPI_vehicleId_date_key" ON "public"."AdvancedVehicleKPI"("vehicleId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "canmeasurement_sessionid_timestamp_unique" ON "public"."CanMeasurement"("sessionId", "timestamp");

-- CreateIndex
CREATE UNIQUE INDEX "DataQualityMetrics_sessionId_key" ON "public"."DataQualityMetrics"("sessionId");

-- CreateIndex
CREATE INDEX "idx_data_quality_percentage" ON "public"."DataQualityMetrics"("porcentajeGPSValido" DESC);

-- CreateIndex
CREATE INDEX "idx_data_quality_session" ON "public"."DataQualityMetrics"("sessionId");

-- CreateIndex
CREATE INDEX "Evidence_sessionId_idx" ON "public"."Evidence"("sessionId");

-- CreateIndex
CREATE INDEX "Evidence_eventId_idx" ON "public"."Evidence"("eventId");

-- CreateIndex
CREATE INDEX "Evidence_gpsMeasurementId_idx" ON "public"."Evidence"("gpsMeasurementId");

-- CreateIndex
CREATE INDEX "Evidence_stabilityMeasurementId_idx" ON "public"."Evidence"("stabilityMeasurementId");

-- CreateIndex
CREATE INDEX "Evidence_type_idx" ON "public"."Evidence"("type");

-- CreateIndex
CREATE INDEX "Lens_organizationId_idx" ON "public"."Lens"("organizationId");

-- CreateIndex
CREATE INDEX "Lens_isActive_idx" ON "public"."Lens"("isActive");

-- CreateIndex
CREATE INDEX "Lens_isDefault_idx" ON "public"."Lens"("isDefault");

-- CreateIndex
CREATE UNIQUE INDEX "Lens_name_version_key" ON "public"."Lens"("name", "version");

-- CreateIndex
CREATE INDEX "AuditLog_decision_idx" ON "public"."AuditLog"("decision");

-- CreateIndex
CREATE INDEX "AuditLog_when_idx" ON "public"."AuditLog"("when" DESC);

-- CreateIndex
CREATE INDEX "AuditLog_organizationId_when_idx" ON "public"."AuditLog"("organizationId", "when" DESC);

-- CreateIndex
CREATE INDEX "AuditLog_sessionId_idx" ON "public"."AuditLog"("sessionId");

-- CreateIndex
CREATE INDEX "AuditLog_who_idx" ON "public"."AuditLog"("who");

-- CreateIndex
CREATE INDEX "Event_status_idx" ON "public"."Event"("status");

-- CreateIndex
CREATE INDEX "Event_timestamp_idx" ON "public"."Event"("timestamp");

-- CreateIndex
CREATE INDEX "Event_type_idx" ON "public"."Event"("type");

-- CreateIndex
CREATE INDEX "idx_event_orgid_timestamp" ON "public"."Event"("organizationId", "timestamp" DESC);

-- CreateIndex
CREATE INDEX "EventVehicle_eventId_idx" ON "public"."EventVehicle"("eventId");

-- CreateIndex
CREATE INDEX "EventVehicle_vehicleId_idx" ON "public"."EventVehicle"("vehicleId");

-- CreateIndex
CREATE UNIQUE INDEX "EventVehicle_eventId_vehicleId_key" ON "public"."EventVehicle"("eventId", "vehicleId");

-- CreateIndex
CREATE UNIQUE INDEX "FileState_fileHash_organizationId_key" ON "public"."FileState"("fileHash", "organizationId");

-- CreateIndex
CREATE INDEX "idx_geocode_cache_coords" ON "public"."GeocodeCache"("latitude", "longitude");

-- CreateIndex
CREATE INDEX "idx_geocode_cache_created" ON "public"."GeocodeCache"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "unique_coordinates" ON "public"."GeocodeCache"("latitude", "longitude");

-- CreateIndex
CREATE UNIQUE INDEX "Geofence_externalId_key" ON "public"."Geofence"("externalId");

-- CreateIndex
CREATE INDEX "Geofence_enabled_idx" ON "public"."Geofence"("enabled");

-- CreateIndex
CREATE INDEX "Geofence_externalId_idx" ON "public"."Geofence"("externalId");

-- CreateIndex
CREATE INDEX "Geofence_organizationId_idx" ON "public"."Geofence"("organizationId");

-- CreateIndex
CREATE INDEX "idx_geofence_geom_gist" ON "public"."Geofence" USING GIST ("geometry_postgis");

-- CreateIndex
CREATE INDEX "idx_geofence_org_enabled" ON "public"."Geofence"("organizationId", "enabled");

-- CreateIndex
CREATE INDEX "GeofenceEvent_geofenceId_idx" ON "public"."GeofenceEvent"("geofenceId");

-- CreateIndex
CREATE INDEX "GeofenceEvent_sessionId_idx" ON "public"."GeofenceEvent"("sessionId");

-- CreateIndex
CREATE INDEX "GeofenceEvent_organizationId_idx" ON "public"."GeofenceEvent"("organizationId");

-- CreateIndex
CREATE INDEX "GeofenceEvent_status_idx" ON "public"."GeofenceEvent"("status");

-- CreateIndex
CREATE INDEX "GeofenceEvent_timestamp_idx" ON "public"."GeofenceEvent"("timestamp");

-- CreateIndex
CREATE INDEX "GeofenceEvent_type_idx" ON "public"."GeofenceEvent"("type");

-- CreateIndex
CREATE INDEX "GeofenceEvent_vehicleId_idx" ON "public"."GeofenceEvent"("vehicleId");

-- CreateIndex
CREATE UNIQUE INDEX "GeofenceVehicleState_vehicleId_organizationId_key" ON "public"."GeofenceVehicleState"("vehicleId", "organizationId");

-- CreateIndex
CREATE INDEX "GestorDeEventoVehicle_gestorDeEventoId_idx" ON "public"."GestorDeEventoVehicle"("gestorDeEventoId");

-- CreateIndex
CREATE INDEX "GestorDeEventoVehicle_vehicleId_idx" ON "public"."GestorDeEventoVehicle"("vehicleId");

-- CreateIndex
CREATE UNIQUE INDEX "GestorDeEventoVehicle_gestorDeEventoId_vehicleId_key" ON "public"."GestorDeEventoVehicle"("gestorDeEventoId", "vehicleId");

-- CreateIndex
CREATE INDEX "idx_gps_geog" ON "public"."GpsMeasurement" USING GIST ("geog");

-- CreateIndex
CREATE INDEX "idx_gps_measurement_session_timestamp" ON "public"."GpsMeasurement"("sessionId", "timestamp");

-- CreateIndex
CREATE INDEX "idx_gps_timestamp" ON "public"."GpsMeasurement"("sessionId", "timestamp");

-- CreateIndex
CREATE INDEX "idx_gpsmeasurement_geog_gist" ON "public"."GpsMeasurement" USING GIST ("geog");

-- CreateIndex
CREATE UNIQUE INDEX "gpsmeasurement_sessionid_timestamp_unique" ON "public"."GpsMeasurement"("sessionId", "timestamp");

-- CreateIndex
CREATE INDEX "IngestionJob_organizationId_detectedAt_idx" ON "public"."IngestionJob"("organizationId", "detectedAt");

-- CreateIndex
CREATE INDEX "IngestionJob_status_idx" ON "public"."IngestionJob"("status");

-- CreateIndex
CREATE INDEX "IngestionJob_status_priority_idx" ON "public"."IngestionJob"("status", "priority");

-- CreateIndex
CREATE INDEX "IngestionJob_vehicleId_idx" ON "public"."IngestionJob"("vehicleId");

-- CreateIndex
CREATE UNIQUE INDEX "IngestionJob_fileHash_organizationId_key" ON "public"."IngestionJob"("fileHash", "organizationId");

-- CreateIndex
CREATE INDEX "MaintenanceSchedule_vehicleId_idx" ON "public"."MaintenanceSchedule"("vehicleId");

-- CreateIndex
CREATE INDEX "MissingFileAlert_organizationId_date_status_idx" ON "public"."MissingFileAlert"("organizationId", "date", "status");

-- CreateIndex
CREATE INDEX "MissingFileAlert_status_idx" ON "public"."MissingFileAlert"("status");

-- CreateIndex
CREATE INDEX "MissingFileAlert_vehicleId_date_idx" ON "public"."MissingFileAlert"("vehicleId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "MissingFileAlert_organizationId_vehicleId_date_key" ON "public"."MissingFileAlert"("organizationId", "vehicleId", "date");

-- CreateIndex
CREATE INDEX "Alert_organizationId_idx" ON "public"."Alert"("organizationId");

-- CreateIndex
CREATE INDEX "Alert_organizationId_type_idx" ON "public"."Alert"("organizationId", "type");

-- CreateIndex
CREATE INDEX "Alert_organizationId_severity_idx" ON "public"."Alert"("organizationId", "severity");

-- CreateIndex
CREATE INDEX "Alert_organizationId_acknowledged_resolvedAt_idx" ON "public"."Alert"("organizationId", "acknowledged", "resolvedAt");

-- CreateIndex
CREATE INDEX "AlertRule_organizationId_idx" ON "public"."AlertRule"("organizationId");

-- CreateIndex
CREATE INDEX "AlertRule_organizationId_enabled_idx" ON "public"."AlertRule"("organizationId", "enabled");

-- CreateIndex
CREATE INDEX "idx_operational_key_session" ON "public"."OperationalKey"("sessionId", "keyType");

-- CreateIndex
CREATE INDEX "idx_operational_key_session_type" ON "public"."OperationalKey"("sessionId", "keyType");

-- CreateIndex
CREATE INDEX "idx_operational_key_time" ON "public"."OperationalKey"("startTime" DESC);

-- CreateIndex
CREATE INDEX "idx_operational_key_type" ON "public"."OperationalKey"("keyType", "startTime" DESC);

-- CreateIndex
CREATE INDEX "idx_operational_key_type_name" ON "public"."OperationalKey"("keyTypeName");

-- CreateIndex
CREATE UNIQUE INDEX "Organization_apiKey_key" ON "public"."Organization"("apiKey");

-- CreateIndex
CREATE INDEX "KnowledgeDocument_organizationId_idx" ON "public"."KnowledgeDocument"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "OrganizationConfig_organizationId_key" ON "public"."OrganizationConfig"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "Park_identifier_key" ON "public"."Park"("identifier");

-- CreateIndex
CREATE INDEX "ProcessingEvent_organizationId_timestamp_idx" ON "public"."ProcessingEvent"("organizationId", "timestamp");

-- CreateIndex
CREATE INDEX "ProcessingEvent_status_timestamp_idx" ON "public"."ProcessingEvent"("status", "timestamp");

-- CreateIndex
CREATE INDEX "ProcessingEvent_vehicleId_timestamp_idx" ON "public"."ProcessingEvent"("vehicleId", "timestamp");

-- CreateIndex
CREATE INDEX "ProcessingLog_createdAt_idx" ON "public"."ProcessingLog"("createdAt" DESC);

-- CreateIndex
CREATE INDEX "ProcessingLog_parserVersion_idx" ON "public"."ProcessingLog"("parserVersion");

-- CreateIndex
CREATE INDEX "ProcessingLog_sessionId_idx" ON "public"."ProcessingLog"("sessionId");

-- CreateIndex
CREATE INDEX "ProcessingLog_status_createdAt_idx" ON "public"."ProcessingLog"("status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "ProcessingLog_status_idx" ON "public"."ProcessingLog"("status");

-- CreateIndex
CREATE INDEX "ProcessingReport_createdAt_idx" ON "public"."ProcessingReport"("createdAt");

-- CreateIndex
CREATE INDEX "ProcessingReport_organizationId_idx" ON "public"."ProcessingReport"("organizationId");

-- CreateIndex
CREATE INDEX "ProcessingReport_userId_idx" ON "public"."ProcessingReport"("userId");

-- CreateIndex
CREATE INDEX "Report_organizationId_idx" ON "public"."Report"("organizationId");

-- CreateIndex
CREATE INDEX "Report_status_idx" ON "public"."Report"("status");

-- CreateIndex
CREATE INDEX "RotativoMeasurement_sessionId_idx" ON "public"."RotativoMeasurement"("sessionId");

-- CreateIndex
CREATE INDEX "RotativoMeasurement_timestamp_idx" ON "public"."RotativoMeasurement"("timestamp");

-- CreateIndex
CREATE INDEX "idx_rotativo_key_time" ON "public"."RotativoMeasurement"("sessionId", "key", "timestamp");

-- CreateIndex
CREATE INDEX "idx_rotativo_measurement_session_timestamp" ON "public"."RotativoMeasurement"("sessionId", "timestamp");

-- CreateIndex
CREATE INDEX "idx_rotativo_state_time" ON "public"."RotativoMeasurement"("sessionId", "state", "timestamp");

-- CreateIndex
CREATE UNIQUE INDEX "rotativomeasurement_sessionid_timestamp_unique" ON "public"."RotativoMeasurement"("sessionId", "timestamp");

-- CreateIndex
CREATE INDEX "ScheduledReport_isActive_nextRunAt_idx" ON "public"."ScheduledReport"("isActive", "nextRunAt");

-- CreateIndex
CREATE INDEX "ScheduledReport_nextRunAt_idx" ON "public"."ScheduledReport"("nextRunAt");

-- CreateIndex
CREATE INDEX "ScheduledReport_organizationId_isActive_idx" ON "public"."ScheduledReport"("organizationId", "isActive");

-- CreateIndex
CREATE INDEX "Session_organizationId_idx" ON "public"."Session"("organizationId");

-- CreateIndex
CREATE INDEX "Session_organizationId_startTime_idx" ON "public"."Session"("organizationId", "startTime");

-- CreateIndex
CREATE INDEX "Session_vehicleId_startTime_idx" ON "public"."Session"("vehicleId", "startTime");

-- CreateIndex
CREATE INDEX "idx_session_org_starttime" ON "public"."Session"("organizationId", "startTime" DESC);

-- CreateIndex
CREATE INDEX "idx_session_org_status" ON "public"."Session"("organizationId", "status");

-- CreateIndex
CREATE INDEX "idx_session_org_vehicle_starttime" ON "public"."Session"("organizationId", "vehicleId", "startTime" DESC);

-- CreateIndex
CREATE INDEX "idx_session_training_metadata" ON "public"."Session" USING GIN ("trainingMetadata");

-- CreateIndex
CREATE INDEX "idx_session_vehicle_date" ON "public"."Session"("vehicleId", "startTime" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "SessionProcessingReport_sessionId_key" ON "public"."SessionProcessingReport"("sessionId");

-- CreateIndex
CREATE INDEX "SessionProcessingReport_createdAt_idx" ON "public"."SessionProcessingReport"("createdAt");

-- CreateIndex
CREATE INDEX "SessionProcessingReport_sessionId_idx" ON "public"."SessionProcessingReport"("sessionId");

-- CreateIndex
CREATE INDEX "SessionProcessingReport_status_idx" ON "public"."SessionProcessingReport"("status");

-- CreateIndex
CREATE INDEX "idx_stability_measurement_session_timestamp" ON "public"."StabilityMeasurement"("sessionId", "timestamp");

-- CreateIndex
CREATE INDEX "idx_stability_measurement_timestamp" ON "public"."StabilityMeasurement"("timestamp");

-- CreateIndex
CREATE INDEX "idx_stability_timestamp" ON "public"."StabilityMeasurement"("sessionId", "timestamp");

-- CreateIndex
CREATE UNIQUE INDEX "stabilitymeasurement_sessionid_timestamp_unique" ON "public"."StabilityMeasurement"("sessionId", "timestamp");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "public"."User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_googleId_key" ON "public"."User"("googleId");

-- CreateIndex
CREATE INDEX "User_email_idx" ON "public"."User"("email");

-- CreateIndex
CREATE INDEX "User_organizationId_role_idx" ON "public"."User"("organizationId", "role");

-- CreateIndex
CREATE INDEX "User_status_idx" ON "public"."User"("status");

-- CreateIndex
CREATE UNIQUE INDEX "UserConfig_userId_key" ON "public"."UserConfig"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_licensePlate_key" ON "public"."Vehicle"("licensePlate");

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_identifier_key" ON "public"."Vehicle"("identifier");

-- CreateIndex
CREATE INDEX "idx_vehicle_identifier" ON "public"."Vehicle"("identifier", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "VehicleConfiguration_vehicleId_key" ON "public"."VehicleConfiguration"("vehicleId");

-- CreateIndex
CREATE INDEX "application_logs_level_timestamp_idx" ON "public"."application_logs"("level", "timestamp");

-- CreateIndex
CREATE INDEX "application_logs_organizationId_timestamp_idx" ON "public"."application_logs"("organizationId", "timestamp");

-- CreateIndex
CREATE INDEX "application_logs_requestId_idx" ON "public"."application_logs"("requestId");

-- CreateIndex
CREATE INDEX "idx_case_studies_created_by" ON "public"."case_studies"("created_by");

-- CreateIndex
CREATE INDEX "idx_case_studies_date" ON "public"."case_studies"("session_date" DESC);

-- CreateIndex
CREATE INDEX "idx_case_studies_organization" ON "public"."case_studies"("organization_id");

-- CreateIndex
CREATE INDEX "idx_case_studies_session" ON "public"."case_studies"("session_id");

-- CreateIndex
CREATE INDEX "idx_case_studies_tags" ON "public"."case_studies" USING GIN ("tags");

-- CreateIndex
CREATE INDEX "idx_case_studies_type" ON "public"."case_studies"("type");

-- CreateIndex
CREATE INDEX "idx_case_studies_vehicle" ON "public"."case_studies"("vehicle_id");

-- CreateIndex
CREATE INDEX "daily_kpi_date_idx" ON "public"."daily_kpi"("date");

-- CreateIndex
CREATE INDEX "daily_kpi_organizationId_idx" ON "public"."daily_kpi"("organizationId");

-- CreateIndex
CREATE INDEX "daily_kpi_vehicleId_idx" ON "public"."daily_kpi"("vehicleId");

-- CreateIndex
CREATE UNIQUE INDEX "daily_kpi_vehicleId_date_key" ON "public"."daily_kpi"("vehicleId", "date");

-- CreateIndex
CREATE INDEX "error_events_organizationId_lastSeen_idx" ON "public"."error_events"("organizationId", "lastSeen");

-- CreateIndex
CREATE INDEX "error_events_resolved_lastSeen_idx" ON "public"."error_events"("resolved", "lastSeen");

-- CreateIndex
CREATE INDEX "idx_evaluations_date" ON "public"."evaluations"("session_date");

-- CreateIndex
CREATE INDEX "idx_evaluations_instructor" ON "public"."evaluations"("instructor_id");

-- CreateIndex
CREATE INDEX "idx_evaluations_org" ON "public"."evaluations"("organization_id");

-- CreateIndex
CREATE INDEX "idx_evaluations_score" ON "public"."evaluations"("score");

-- CreateIndex
CREATE INDEX "idx_evaluations_session" ON "public"."evaluations"("session_id");

-- CreateIndex
CREATE INDEX "idx_evaluations_status" ON "public"."evaluations"("status");

-- CreateIndex
CREATE INDEX "idx_geofence_usage_logs_organization" ON "public"."geofence_usage_logs"("organizationId");

-- CreateIndex
CREATE INDEX "idx_geofence_usage_logs_source_timestamp" ON "public"."geofence_usage_logs"("source", "timestamp");

-- CreateIndex
CREATE INDEX "idx_geofence_usage_logs_timestamp" ON "public"."geofence_usage_logs"("timestamp");

-- CreateIndex
CREATE INDEX "metric_aggregations_name_period_timestamp_idx" ON "public"."metric_aggregations"("name", "period", "timestamp");

-- CreateIndex
CREATE INDEX "metrics_name_timestamp_idx" ON "public"."metrics"("name", "timestamp");

-- CreateIndex
CREATE INDEX "metrics_organizationId_timestamp_idx" ON "public"."metrics"("organizationId", "timestamp");

-- CreateIndex
CREATE INDEX "idx_operational_state_segments_session" ON "public"."operational_state_segments"("sessionId");

-- CreateIndex
CREATE INDEX "idx_operational_state_segments_session_clave" ON "public"."operational_state_segments"("sessionId", "clave");

-- CreateIndex
CREATE INDEX "idx_operational_state_segments_session_start" ON "public"."operational_state_segments"("sessionId", "startTime");

-- CreateIndex
CREATE INDEX "performance_alerts_organizationId_resolved_createdAt_idx" ON "public"."performance_alerts"("organizationId", "resolved", "createdAt");

-- CreateIndex
CREATE INDEX "idx_processing_log_session" ON "public"."processing_log"("session_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_processing_log_status" ON "public"."processing_log"("status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_processing_log_type" ON "public"."processing_log"("processing_type", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_speed_cache_geog" ON "public"."speed_limits_cache" USING GIST ("geog");

-- CreateIndex
CREATE UNIQUE INDEX "unique_coords" ON "public"."speed_limits_cache"("lat", "lon");

-- CreateIndex
CREATE UNIQUE INDEX "speed_limits_config_road_type_vehicle_type_organization_id_key" ON "public"."speed_limits_config"("road_type", "vehicle_type", "organization_id");

-- CreateIndex
CREATE INDEX "idx_speed_org_type_time" ON "public"."speed_violations"("organizationId", "violationType", "timestamp" DESC);

-- CreateIndex
CREATE INDEX "idx_speed_violations_session" ON "public"."speed_violations"("sessionId");

-- CreateIndex
CREATE INDEX "idx_speed_violations_session_timestamp" ON "public"."speed_violations"("sessionId", "timestamp");

-- CreateIndex
CREATE INDEX "idx_speed_violations_session_type" ON "public"."speed_violations"("sessionId", "violationType");

-- CreateIndex
CREATE INDEX "idx_speed_violations_timestamp" ON "public"."speed_violations"("timestamp");

-- CreateIndex
CREATE INDEX "idx_speed_violations_type" ON "public"."speed_violations"("violationType");

-- CreateIndex
CREATE INDEX "speed_violations_organizationId_idx" ON "public"."speed_violations"("organizationId");

-- CreateIndex
CREATE INDEX "speed_violations_vehicleId_idx" ON "public"."speed_violations"("vehicleId");

-- CreateIndex
CREATE INDEX "idx_stability_events_dedupekey" ON "public"."stability_events"("dedupeKey");

-- CreateIndex
CREATE INDEX "idx_stability_events_geog" ON "public"."stability_events" USING GIST ("geog");

-- CreateIndex
CREATE INDEX "idx_stability_events_key_type" ON "public"."stability_events"("keyType", "timestamp" DESC);

-- CreateIndex
CREATE INDEX "idx_stability_events_rotativo" ON "public"."stability_events"("rotativoState");

-- CreateIndex
CREATE INDEX "idx_stability_events_session" ON "public"."stability_events"("session_id");

-- CreateIndex
CREATE INDEX "idx_stability_events_session_time" ON "public"."stability_events"("session_id", "timestamp" DESC);

-- CreateIndex
CREATE INDEX "idx_stability_events_session_timestamp" ON "public"."stability_events"("session_id", "timestamp");

-- CreateIndex
CREATE INDEX "idx_stability_events_severity" ON "public"."stability_events"("severity", "timestamp" DESC);

-- CreateIndex
CREATE INDEX "idx_stability_events_severity_time" ON "public"."stability_events"("severity", "timestamp" DESC);

-- CreateIndex
CREATE INDEX "idx_stability_events_speed" ON "public"."stability_events"("speed");

-- CreateIndex
CREATE INDEX "idx_stability_events_time" ON "public"."stability_events"("timestamp");

-- CreateIndex
CREATE INDEX "idx_stability_events_type" ON "public"."stability_events"("type");

-- CreateIndex
CREATE INDEX "idx_stability_session_sev_time" ON "public"."stability_events"("session_id", "severity", "timestamp" DESC);

-- CreateIndex
CREATE INDEX "stability_events_session_idx" ON "public"."stability_events"("session_id");

-- CreateIndex
CREATE INDEX "stability_events_time_idx" ON "public"."stability_events"("timestamp");

-- CreateIndex
CREATE UNIQUE INDEX "unique_event_per_session_dedup" ON "public"."stability_events"("session_id", "dedupeKey");

-- CreateIndex
CREATE INDEX "idx_student_badges_code" ON "public"."student_badges"("badge_code");

-- CreateIndex
CREATE INDEX "idx_student_badges_student" ON "public"."student_badges"("student_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_badges_unique" ON "public"."student_badges"("student_id", "badge_code");

-- CreateIndex
CREATE INDEX "idx_student_exercises_case" ON "public"."student_exercises"("case_study_id");

-- CreateIndex
CREATE INDEX "idx_student_exercises_org" ON "public"."student_exercises"("organization_id");

-- CreateIndex
CREATE INDEX "idx_student_exercises_status" ON "public"."student_exercises"("status");

-- CreateIndex
CREATE INDEX "idx_student_exercises_submitted" ON "public"."student_exercises"("submitted_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "student_progress_unique" ON "public"."student_progress"("student_id");

-- CreateIndex
CREATE INDEX "idx_student_progress_score" ON "public"."student_progress"("average_score");

-- CreateIndex
CREATE INDEX "idx_student_progress_student" ON "public"."student_progress"("student_id");

-- CreateIndex
CREATE INDEX "idx_students_instructor" ON "public"."students"("instructor_id");

-- CreateIndex
CREATE INDEX "idx_students_level" ON "public"."students"("level");

-- CreateIndex
CREATE INDEX "idx_students_org" ON "public"."students"("organization_id");

-- CreateIndex
CREATE INDEX "idx_students_status" ON "public"."students"("status");

-- CreateIndex
CREATE INDEX "web_vitals_name_timestamp_idx" ON "public"."web_vitals"("name", "timestamp");

-- CreateIndex
CREATE INDEX "web_vitals_organizationId_timestamp_idx" ON "public"."web_vitals"("organizationId", "timestamp");

-- AddForeignKey
ALTER TABLE "public"."AccionDisparada" ADD CONSTRAINT "AccionDisparada_ejecucionId_fkey" FOREIGN KEY ("ejecucionId") REFERENCES "public"."EjecucionEvento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AdvancedVehicleKPI" ADD CONSTRAINT "AdvancedVehicleKPI_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AdvancedVehicleKPI" ADD CONSTRAINT "AdvancedVehicleKPI_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "public"."Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ArchivoSubido" ADD CONSTRAINT "ArchivoSubido_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ArchivoSubido" ADD CONSTRAINT "ArchivoSubido_vehiculoId_fkey" FOREIGN KEY ("vehiculoId") REFERENCES "public"."Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CanMeasurement" ADD CONSTRAINT "CanMeasurement_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."DailyProcessingReport" ADD CONSTRAINT "DailyProcessingReport_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DataQualityMetrics" ADD CONSTRAINT "fk_data_quality_session" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Evidence" ADD CONSTRAINT "Evidence_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Evidence" ADD CONSTRAINT "Evidence_gpsMeasurementId_fkey" FOREIGN KEY ("gpsMeasurementId") REFERENCES "public"."GpsMeasurement"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Evidence" ADD CONSTRAINT "Evidence_stabilityMeasurementId_fkey" FOREIGN KEY ("stabilityMeasurementId") REFERENCES "public"."StabilityMeasurement"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Evidence" ADD CONSTRAINT "Evidence_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "public"."stability_events"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Lens" ADD CONSTRAINT "Lens_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AuditLog" ADD CONSTRAINT "AuditLog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AuditLog" ADD CONSTRAINT "AuditLog_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EjecucionEvento" ADD CONSTRAINT "EjecucionEvento_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "public"."GestorDeEvento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EjecucionEvento" ADD CONSTRAINT "EjecucionEvento_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EjecucionEvento" ADD CONSTRAINT "EjecucionEvento_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "public"."Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Event" ADD CONSTRAINT "Event_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Event" ADD CONSTRAINT "Event_parkId_fkey" FOREIGN KEY ("parkId") REFERENCES "public"."Park"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Event" ADD CONSTRAINT "Event_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "public"."Zone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EventCondition" ADD CONSTRAINT "EventCondition_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "public"."GestorDeEvento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EventVehicle" ADD CONSTRAINT "EventVehicle_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "public"."Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EventVehicle" ADD CONSTRAINT "EventVehicle_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "public"."Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EventoVariableVisible" ADD CONSTRAINT "EventoVariableVisible_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "public"."GestorDeEvento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."FileState" ADD CONSTRAINT "FileState_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."FileState" ADD CONSTRAINT "FileState_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "public"."Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Geofence" ADD CONSTRAINT "Geofence_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GeofenceEvent" ADD CONSTRAINT "GeofenceEvent_geofenceId_fkey" FOREIGN KEY ("geofenceId") REFERENCES "public"."Geofence"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GeofenceEvent" ADD CONSTRAINT "GeofenceEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GeofenceEvent" ADD CONSTRAINT "GeofenceEvent_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GeofenceEvent" ADD CONSTRAINT "GeofenceEvent_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "public"."Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GeofenceRule" ADD CONSTRAINT "GeofenceRule_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GeofenceRule" ADD CONSTRAINT "GeofenceRule_parkId_fkey" FOREIGN KEY ("parkId") REFERENCES "public"."Park"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GeofenceRule" ADD CONSTRAINT "GeofenceRule_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "public"."Zone"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GeofenceVehicleState" ADD CONSTRAINT "GeofenceVehicleState_geofenceId_fkey" FOREIGN KEY ("geofenceId") REFERENCES "public"."Geofence"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GeofenceVehicleState" ADD CONSTRAINT "GeofenceVehicleState_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GestorDeEvento" ADD CONSTRAINT "GestorDeEvento_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GestorDeEvento" ADD CONSTRAINT "fk_gestorevento_organization" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."GestorDeEventoVehicle" ADD CONSTRAINT "GestorDeEventoVehicle_gestorDeEventoId_fkey" FOREIGN KEY ("gestorDeEventoId") REFERENCES "public"."GestorDeEvento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GestorDeEventoVehicle" ADD CONSTRAINT "GestorDeEventoVehicle_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "public"."Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GpsMeasurement" ADD CONSTRAINT "GpsMeasurement_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."InformeGenerado" ADD CONSTRAINT "InformeGenerado_ejecucionEventoId_fkey" FOREIGN KEY ("ejecucionEventoId") REFERENCES "public"."EjecucionEvento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InformeGenerado" ADD CONSTRAINT "InformeGenerado_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InformeGenerado" ADD CONSTRAINT "InformeGenerado_sugerenciaIAId_fkey" FOREIGN KEY ("sugerenciaIAId") REFERENCES "public"."SugerenciaIA"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InformeGenerado" ADD CONSTRAINT "InformeGenerado_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InformeGenerado" ADD CONSTRAINT "InformeGenerado_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "public"."Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."IngestionJob" ADD CONSTRAINT "IngestionJob_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."IngestionJob" ADD CONSTRAINT "IngestionJob_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "public"."Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."LogAuditoria" ADD CONSTRAINT "LogAuditoria_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "public"."Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."MaintenanceSchedule" ADD CONSTRAINT "MaintenanceSchedule_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "public"."Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."MissingFileAlert" ADD CONSTRAINT "MissingFileAlert_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."MissingFileAlert" ADD CONSTRAINT "MissingFileAlert_resolvedBy_fkey" FOREIGN KEY ("resolvedBy") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."MissingFileAlert" ADD CONSTRAINT "MissingFileAlert_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "public"."Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Alert" ADD CONSTRAINT "Alert_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AlertRule" ADD CONSTRAINT "AlertRule_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."OperationalKey" ADD CONSTRAINT "fk_operational_key_session" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."KnowledgeDocument" ADD CONSTRAINT "KnowledgeDocument_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."OrganizationConfig" ADD CONSTRAINT "OrganizationConfig_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Park" ADD CONSTRAINT "Park_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ParkKPI" ADD CONSTRAINT "ParkKPI_parkId_fkey" FOREIGN KEY ("parkId") REFERENCES "public"."Park"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ProcessingEvent" ADD CONSTRAINT "ProcessingEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ProcessingEvent" ADD CONSTRAINT "ProcessingEvent_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "public"."Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ProcessingLog" ADD CONSTRAINT "ProcessingLog_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."RealtimePosition" ADD CONSTRAINT "RealtimePosition_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "public"."Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Report" ADD CONSTRAINT "Report_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Report" ADD CONSTRAINT "Report_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."RotativoMeasurement" ADD CONSTRAINT "rotativomeasurement_sessionid_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."ScheduledReport" ADD CONSTRAINT "ScheduledReport_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ScheduledReport" ADD CONSTRAINT "ScheduledReport_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ScheduledReport" ADD CONSTRAINT "ScheduledReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Session" ADD CONSTRAINT "Session_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Session" ADD CONSTRAINT "Session_parkId_fkey" FOREIGN KEY ("parkId") REFERENCES "public"."Park"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Session" ADD CONSTRAINT "Session_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "public"."Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Session" ADD CONSTRAINT "Session_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "public"."Zone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SessionProcessingReport" ADD CONSTRAINT "SessionProcessingReport_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SessionUploadLog" ADD CONSTRAINT "SessionUploadLog_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SessionUploadLog" ADD CONSTRAINT "SessionUploadLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."StabilityMeasurement" ADD CONSTRAINT "StabilityMeasurement_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."SugerenciaIA" ADD CONSTRAINT "SugerenciaIA_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SugerenciaIA" ADD CONSTRAINT "SugerenciaIA_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "public"."Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."User" ADD CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."UserConfig" ADD CONSTRAINT "UserConfig_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Vehicle" ADD CONSTRAINT "Vehicle_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Vehicle" ADD CONSTRAINT "Vehicle_parkId_fkey" FOREIGN KEY ("parkId") REFERENCES "public"."Park"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Vehicle" ADD CONSTRAINT "Vehicle_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."VehicleConfiguration" ADD CONSTRAINT "VehicleConfiguration_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "public"."Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."VehicleKPI" ADD CONSTRAINT "VehicleKPI_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "public"."Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Zone" ADD CONSTRAINT "Zone_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Zone" ADD CONSTRAINT "Zone_parkId_fkey" FOREIGN KEY ("parkId") REFERENCES "public"."Park"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ZoneAudit" ADD CONSTRAINT "ZoneAudit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ZoneAudit" ADD CONSTRAINT "ZoneAudit_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "public"."Zone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."case_studies" ADD CONSTRAINT "case_studies_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."case_studies" ADD CONSTRAINT "case_studies_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."Organization"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."case_studies" ADD CONSTRAINT "case_studies_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."daily_kpi" ADD CONSTRAINT "daily_kpi_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."daily_kpi" ADD CONSTRAINT "daily_kpi_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "public"."Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."evaluations" ADD CONSTRAINT "evaluations_exercise_id_fkey" FOREIGN KEY ("exercise_id") REFERENCES "public"."student_exercises"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."evaluations" ADD CONSTRAINT "evaluations_instructor_id_fkey" FOREIGN KEY ("instructor_id") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."evaluations" ADD CONSTRAINT "evaluations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."Organization"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."evaluations" ADD CONSTRAINT "evaluations_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."operational_state_segments" ADD CONSTRAINT "fk_operational_state_segments_session" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."processing_log" ADD CONSTRAINT "processing_log_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."speed_violations" ADD CONSTRAINT "speed_violations_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."speed_violations" ADD CONSTRAINT "speed_violations_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."speed_violations" ADD CONSTRAINT "speed_violations_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "public"."Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."stability_events" ADD CONSTRAINT "fk_session" FOREIGN KEY ("session_id") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."stability_events" ADD CONSTRAINT "stability_events_lensId_fkey" FOREIGN KEY ("lensId") REFERENCES "public"."Lens"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."student_badges" ADD CONSTRAINT "student_badges_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."student_exercises" ADD CONSTRAINT "student_exercises_case_study_id_fkey" FOREIGN KEY ("case_study_id") REFERENCES "public"."case_studies"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."student_exercises" ADD CONSTRAINT "student_exercises_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."Organization"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."student_exercises" ADD CONSTRAINT "student_exercises_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "public"."User"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."student_exercises" ADD CONSTRAINT "student_exercises_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."student_progress" ADD CONSTRAINT "student_progress_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."students" ADD CONSTRAINT "students_instructor_id_fkey" FOREIGN KEY ("instructor_id") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."students" ADD CONSTRAINT "students_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."Organization"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
