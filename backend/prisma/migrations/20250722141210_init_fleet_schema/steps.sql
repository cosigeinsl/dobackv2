-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'USER', 'OPERATOR', 'VIEWER');

-- CreateEnum
CREATE TYPE "SessionType" AS ENUM ('ROUTINE', 'MAINTENANCE', 'EMERGENCY', 'TEST', 'TRAINING');

-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'CANCELLED', 'ERROR', 'PAUSED');

-- CreateEnum
CREATE TYPE "VehicleType" AS ENUM ('TRUCK', 'VAN', 'CAR', 'BUS', 'MOTORCYCLE', 'OTHER', 'ESCALA', 'BRP', 'FORESTAL');

-- CreateEnum
CREATE TYPE "VehicleStatus" AS ENUM ('ACTIVE', 'MAINTENANCE', 'INACTIVE', 'REPAIR');

-- CreateEnum
CREATE TYPE "EventType" AS ENUM ('STABILITY', 'CAN', 'COMBINED', 'GPS', 'SYSTEM', 'MAINTENANCE', 'CUSTOM');

-- CreateEnum
CREATE TYPE "EventStatus" AS ENUM ('ACTIVE', 'ACKNOWLEDGED', 'RESOLVED', 'EXPIRED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "EventConditionType" AS ENUM ('STABILITY', 'CAN', 'GPS', 'COMBINED');

-- CreateEnum
CREATE TYPE "EventConditionOperator" AS ENUM ('EQUALS', 'NOT_EQUALS', 'GREATER_THAN', 'LESS_THAN', 'GREATER_EQUALS', 'LESS_EQUALS', 'BETWEEN', 'IN_RANGE');

-- CreateEnum
CREATE TYPE "EventLogicOperator" AS ENUM ('AND', 'OR');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('EVENT', 'SYSTEM', 'MAINTENANCE', 'ALERT');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'SENT', 'DELIVERED', 'READ', 'FAILED');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('EMAIL', 'PUSH', 'IN_APP', 'SMS');

-- CreateEnum
CREATE TYPE "ReportType" AS ENUM ('STABILITY', 'CAN_GPS', 'AI', 'EVENT', 'COMPARATIVE', 'TRENDS', 'MAINTENANCE');

-- CreateEnum
CREATE TYPE "ReportFormat" AS ENUM ('PDF', 'EXCEL', 'CSV', 'JSON');

-- CreateEnum
CREATE TYPE "ReportSchedule" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'CUSTOM');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('PENDING', 'READY', 'FAILED');

-- CreateEnum
CREATE TYPE "MaintenancePriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "MaintenanceStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "MaintenanceType" AS ENUM ('PREVENTIVE', 'CORRECTIVE', 'PREDICTIVE');

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "apiKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrganizationConfig" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "reportSchedule" "ReportSchedule" NOT NULL DEFAULT 'MONTHLY',
    "notificationSettings" JSONB NOT NULL,
    "stabilityThresholds" JSONB NOT NULL,
    "telemetryThresholds" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrganizationConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "organizationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'USER',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserConfig" (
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
CREATE TABLE "Vehicle" (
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
    "type" "VehicleType" NOT NULL,
    "status" "VehicleStatus" NOT NULL DEFAULT 'ACTIVE',
    "parkId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Vehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VehicleConfiguration" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "vehicleId" TEXT NOT NULL,
    "stabilityThresholds" JSONB NOT NULL,
    "telemetryThresholds" JSONB NOT NULL,
    "maintenanceSchedule" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VehicleConfiguration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "vehicleId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "endTime" TIMESTAMP(3),
    "startTime" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sequence" INTEGER NOT NULL,
    "sessionNumber" INTEGER NOT NULL,
    "status" "SessionStatus" NOT NULL DEFAULT 'ACTIVE',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "type" "SessionType" NOT NULL DEFAULT 'ROUTINE',
    "weatherConditions" JSONB,
    "organizationId" TEXT NOT NULL,
    "parkId" TEXT,
    "zoneId" TEXT,
    "source" TEXT NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StabilityMeasurement" (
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

    CONSTRAINT "StabilityMeasurement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CanMeasurement" (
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
CREATE TABLE "GpsMeasurement" (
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

    CONSTRAINT "GpsMeasurement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RotativoMeasurement" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "sessionId" TEXT NOT NULL,
    "timestamp" TIMESTAMP(6) NOT NULL,
    "state" TEXT NOT NULL,
    "createdAt" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RotativoMeasurement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GestorDeEvento" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "description" TEXT,
    "type" "EventType" NOT NULL,
    "status" "EventStatus" NOT NULL DEFAULT 'ACTIVE',
    "isPredefined" BOOLEAN NOT NULL DEFAULT false,
    "logicOperator" "EventLogicOperator" NOT NULL DEFAULT 'AND',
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
CREATE TABLE "EventCondition" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "eventId" TEXT NOT NULL,
    "type" "EventConditionType" NOT NULL,
    "variable" TEXT NOT NULL,
    "operator" "EventConditionOperator" NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "value2" DOUBLE PRECISION,
    "unit" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventCondition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventoVariableVisible" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "eventoId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "orden" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventoVariableVisible_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EjecucionEvento" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "eventId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "sessionId" TEXT,
    "triggeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "data" JSONB NOT NULL,
    "displayData" JSONB NOT NULL,
    "location" JSONB,
    "status" "EventStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EjecucionEvento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccionDisparada" (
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
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "userId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "message" TEXT NOT NULL,
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "sentAt" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LogAuditoria" (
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
CREATE TABLE "ArchivoSubido" (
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

    CONSTRAINT "ArchivoSubido_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InformeGenerado" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "userId" TEXT NOT NULL,
    "sessionId" TEXT,
    "vehicleId" TEXT,
    "sugerenciaIAId" TEXT,
    "ejecucionEventoId" TEXT,
    "tipo" "ReportType" NOT NULL,
    "formato" "ReportFormat" NOT NULL,
    "urlPdf" TEXT NOT NULL,
    "generadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InformeGenerado_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SugerenciaIA" (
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
CREATE TABLE "Event" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "type" "EventType" NOT NULL,
    "status" "EventStatus" NOT NULL,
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
CREATE TABLE "EventVehicle" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "eventId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventVehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GestorDeEventoVehicle" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "gestorDeEventoId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GestorDeEventoVehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "debug_overspeed" (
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
CREATE TABLE "stability_events" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "session_id" TEXT NOT NULL,
    "timestamp" TIMESTAMPTZ(6) NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lon" DOUBLE PRECISION NOT NULL,
    "type" TEXT NOT NULL,
    "details" JSONB,

    CONSTRAINT "stability_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Report" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "filePath" TEXT,
    "sizeBytes" INTEGER,
    "params" JSONB NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "sha256" TEXT,

    CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MaintenanceRecord" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "vehicleId" TEXT NOT NULL,
    "userId" TEXT,
    "tipo" "MaintenanceType" NOT NULL,
    "descripcion" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "kilometraje" DOUBLE PRECISION,
    "costo" DOUBLE PRECISION,
    "estado" "MaintenanceStatus" NOT NULL DEFAULT 'PENDING',
    "prioridad" "MaintenancePriority" NOT NULL DEFAULT 'MEDIUM',
    "notas" TEXT,
    "partes" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MaintenanceRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Park" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "geometry" JSONB NOT NULL,
    "organizationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Park_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Zone" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "geometry" JSONB NOT NULL,
    "organizationId" TEXT NOT NULL,
    "parkId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Zone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VehicleKPI" (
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
CREATE TABLE "ParkKPI" (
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
CREATE TABLE "SessionUploadLog" (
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
CREATE TABLE "ZoneAudit" (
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
CREATE TABLE "QualityReport" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "date" TIMESTAMP(3) NOT NULL,
    "metrics" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QualityReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RealtimePosition" (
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

-- CreateIndex
CREATE UNIQUE INDEX "Organization_apiKey_key" ON "Organization"("apiKey");

-- CreateIndex
CREATE UNIQUE INDEX "OrganizationConfig_organizationId_key" ON "OrganizationConfig"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "UserConfig_userId_key" ON "UserConfig"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_licensePlate_key" ON "Vehicle"("licensePlate");

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_identifier_key" ON "Vehicle"("identifier");

-- CreateIndex
CREATE UNIQUE INDEX "VehicleConfiguration_vehicleId_key" ON "VehicleConfiguration"("vehicleId");

-- CreateIndex
CREATE UNIQUE INDEX "stabilitymeasurement_sessionid_timestamp_unique" ON "StabilityMeasurement"("sessionId", "timestamp");

-- CreateIndex
CREATE UNIQUE INDEX "canmeasurement_sessionid_timestamp_unique" ON "CanMeasurement"("sessionId", "timestamp");

-- CreateIndex
CREATE UNIQUE INDEX "gpsmeasurement_sessionid_timestamp_unique" ON "GpsMeasurement"("sessionId", "timestamp");

-- CreateIndex
CREATE INDEX "RotativoMeasurement_sessionId_idx" ON "RotativoMeasurement"("sessionId");

-- CreateIndex
CREATE INDEX "RotativoMeasurement_timestamp_idx" ON "RotativoMeasurement"("timestamp");

-- CreateIndex
CREATE UNIQUE INDEX "rotativomeasurement_sessionid_timestamp_unique" ON "RotativoMeasurement"("sessionId", "timestamp");

-- CreateIndex
CREATE INDEX "Event_timestamp_idx" ON "Event"("timestamp");

-- CreateIndex
CREATE INDEX "Event_type_idx" ON "Event"("type");

-- CreateIndex
CREATE INDEX "Event_status_idx" ON "Event"("status");

-- CreateIndex
CREATE INDEX "idx_event_orgid_timestamp" ON "Event"("organizationId", "timestamp" DESC);

-- CreateIndex
CREATE INDEX "EventVehicle_eventId_idx" ON "EventVehicle"("eventId");

-- CreateIndex
CREATE INDEX "EventVehicle_vehicleId_idx" ON "EventVehicle"("vehicleId");

-- CreateIndex
CREATE UNIQUE INDEX "EventVehicle_eventId_vehicleId_key" ON "EventVehicle"("eventId", "vehicleId");

-- CreateIndex
CREATE INDEX "GestorDeEventoVehicle_gestorDeEventoId_idx" ON "GestorDeEventoVehicle"("gestorDeEventoId");

-- CreateIndex
CREATE INDEX "GestorDeEventoVehicle_vehicleId_idx" ON "GestorDeEventoVehicle"("vehicleId");

-- CreateIndex
CREATE UNIQUE INDEX "GestorDeEventoVehicle_gestorDeEventoId_vehicleId_key" ON "GestorDeEventoVehicle"("gestorDeEventoId", "vehicleId");

-- CreateIndex
CREATE INDEX "idx_stability_events_session" ON "stability_events"("session_id");

-- CreateIndex
CREATE INDEX "idx_stability_events_time" ON "stability_events"("timestamp");

-- CreateIndex
CREATE INDEX "idx_stability_events_type" ON "stability_events"("type");

-- CreateIndex
CREATE INDEX "stability_events_session_idx" ON "stability_events"("session_id");

-- CreateIndex
CREATE INDEX "stability_events_time_idx" ON "stability_events"("timestamp");

-- CreateIndex
CREATE INDEX "idx_stability_events_session_time" ON "stability_events"("session_id", "timestamp" DESC);

-- CreateIndex
CREATE INDEX "Report_organizationId_idx" ON "Report"("organizationId");

-- CreateIndex
CREATE INDEX "Report_status_idx" ON "Report"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Park_identifier_key" ON "Park"("identifier");

-- AddForeignKey
ALTER TABLE "OrganizationConfig" ADD CONSTRAINT "OrganizationConfig_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserConfig" ADD CONSTRAINT "UserConfig_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_parkId_fkey" FOREIGN KEY ("parkId") REFERENCES "Park"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleConfiguration" ADD CONSTRAINT "VehicleConfiguration_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_parkId_fkey" FOREIGN KEY ("parkId") REFERENCES "Park"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "Zone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StabilityMeasurement" ADD CONSTRAINT "StabilityMeasurement_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "CanMeasurement" ADD CONSTRAINT "CanMeasurement_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "GpsMeasurement" ADD CONSTRAINT "GpsMeasurement_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "RotativoMeasurement" ADD CONSTRAINT "rotativomeasurement_sessionid_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "GestorDeEvento" ADD CONSTRAINT "GestorDeEvento_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GestorDeEvento" ADD CONSTRAINT "fk_gestorevento_organization" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "EventCondition" ADD CONSTRAINT "EventCondition_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "GestorDeEvento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoVariableVisible" ADD CONSTRAINT "EventoVariableVisible_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "GestorDeEvento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EjecucionEvento" ADD CONSTRAINT "EjecucionEvento_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "GestorDeEvento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EjecucionEvento" ADD CONSTRAINT "EjecucionEvento_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EjecucionEvento" ADD CONSTRAINT "EjecucionEvento_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccionDisparada" ADD CONSTRAINT "AccionDisparada_ejecucionId_fkey" FOREIGN KEY ("ejecucionId") REFERENCES "EjecucionEvento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LogAuditoria" ADD CONSTRAINT "LogAuditoria_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArchivoSubido" ADD CONSTRAINT "ArchivoSubido_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArchivoSubido" ADD CONSTRAINT "ArchivoSubido_vehiculoId_fkey" FOREIGN KEY ("vehiculoId") REFERENCES "Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InformeGenerado" ADD CONSTRAINT "InformeGenerado_ejecucionEventoId_fkey" FOREIGN KEY ("ejecucionEventoId") REFERENCES "EjecucionEvento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InformeGenerado" ADD CONSTRAINT "InformeGenerado_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InformeGenerado" ADD CONSTRAINT "InformeGenerado_sugerenciaIAId_fkey" FOREIGN KEY ("sugerenciaIAId") REFERENCES "SugerenciaIA"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InformeGenerado" ADD CONSTRAINT "InformeGenerado_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InformeGenerado" ADD CONSTRAINT "InformeGenerado_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SugerenciaIA" ADD CONSTRAINT "SugerenciaIA_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SugerenciaIA" ADD CONSTRAINT "SugerenciaIA_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "Zone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_parkId_fkey" FOREIGN KEY ("parkId") REFERENCES "Park"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventVehicle" ADD CONSTRAINT "EventVehicle_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventVehicle" ADD CONSTRAINT "EventVehicle_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GestorDeEventoVehicle" ADD CONSTRAINT "GestorDeEventoVehicle_gestorDeEventoId_fkey" FOREIGN KEY ("gestorDeEventoId") REFERENCES "GestorDeEvento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GestorDeEventoVehicle" ADD CONSTRAINT "GestorDeEventoVehicle_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stability_events" ADD CONSTRAINT "fk_session" FOREIGN KEY ("session_id") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Park" ADD CONSTRAINT "Park_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Zone" ADD CONSTRAINT "Zone_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Zone" ADD CONSTRAINT "Zone_parkId_fkey" FOREIGN KEY ("parkId") REFERENCES "Park"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleKPI" ADD CONSTRAINT "VehicleKPI_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParkKPI" ADD CONSTRAINT "ParkKPI_parkId_fkey" FOREIGN KEY ("parkId") REFERENCES "Park"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionUploadLog" ADD CONSTRAINT "SessionUploadLog_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionUploadLog" ADD CONSTRAINT "SessionUploadLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ZoneAudit" ADD CONSTRAINT "ZoneAudit_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "Zone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ZoneAudit" ADD CONSTRAINT "ZoneAudit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RealtimePosition" ADD CONSTRAINT "RealtimePosition_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
