-- Enums
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'MANAGER', 'OBSERVER');
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'SUSPENDED');
CREATE TYPE "VehicleType" AS ENUM ('TRUCK', 'VAN', 'CAR', 'BUS', 'MOTORCYCLE', 'OTHER');
CREATE TYPE "VehicleStatus" AS ENUM ('ACTIVE', 'MAINTENANCE', 'INACTIVE', 'REPAIR');
CREATE TYPE "SessionType" AS ENUM ('ROUTINE', 'EMERGENCY', 'MAINTENANCE');
CREATE TYPE "SessionStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'ERROR');
CREATE TYPE "ReportType" AS ENUM ('PROFESSIONAL', 'WEEKLY', 'AI', 'EVENT');
CREATE TYPE "ReportStatus" AS ENUM ('PENDING', 'READY', 'FAILED', 'EXPIRED');
CREATE TYPE "FileType" AS ENUM ('CAN', 'GPS', 'STABILITY', 'ROTATIVO');
CREATE TYPE "IngestStatus" AS ENUM ('PENDING', 'PROCESSED', 'FAILED');
CREATE TYPE "EventType" AS ENUM ('STABILITY', 'CAN', 'GPS', 'COMBINED', 'SYSTEM', 'MAINTENANCE');
CREATE TYPE "EventStatus" AS ENUM ('ACTIVE', 'ACKNOWLEDGED', 'RESOLVED', 'EXPIRED');
CREATE TYPE "EventConditionType" AS ENUM ('STABILITY', 'CAN', 'GPS', 'COMBINED');
CREATE TYPE "EventConditionOperator" AS ENUM ('EQUALS', 'NOT_EQUALS', 'GREATER_THAN', 'LESS_THAN', 'GREATER_EQUALS', 'LESS_EQUALS', 'BETWEEN', 'IN_RANGE');
CREATE TYPE "EventLogicOperator" AS ENUM ('AND', 'OR');
CREATE TYPE "TriggerType" AS ENUM ('AUTO', 'MANUAL');
CREATE TYPE "NotificationType" AS ENUM ('EVENT', 'SYSTEM', 'MAINTENANCE', 'ALERT');
CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'SENT', 'DELIVERED', 'READ', 'FAILED');
CREATE TYPE "NotificationChannel" AS ENUM ('EMAIL', 'PUSH', 'IN_APP', 'SMS');

-- Organization
CREATE TABLE "Organization" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "api_key" TEXT UNIQUE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "OrganizationSettings" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "organizationId" TEXT UNIQUE NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'es',
    "theme" TEXT NOT NULL DEFAULT 'light',
    "timezone" TEXT NOT NULL DEFAULT 'Europe/Madrid',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OrganizationSettings_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE
);

CREATE TABLE "User" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "email" TEXT UNIQUE NOT NULL,
    "name" TEXT,
    "passwordHash" TEXT,
    "role" "UserRole" NOT NULL DEFAULT 'MANAGER',
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE
);

CREATE TABLE "AuditLog" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditLog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE,
    CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id")
);

-- Vehicle & Session
CREATE TABLE "Vehicle" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "identifier" TEXT UNIQUE NOT NULL,
    "name" TEXT,
    "model" TEXT,
    "licensePlate" TEXT,
    "type" "VehicleType" NOT NULL DEFAULT 'TRUCK',
    "status" "VehicleStatus" NOT NULL DEFAULT 'ACTIVE',
    "parkId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Vehicle_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE
);

CREATE TABLE "Session" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "userId" TEXT,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3),
    "sequence" INTEGER,
    "sessionNumber" INTEGER,
    "type" "SessionType" NOT NULL DEFAULT 'ROUTINE',
    "status" "SessionStatus" NOT NULL DEFAULT 'ACTIVE',
    "source" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Session_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE,
    CONSTRAINT "Session_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE,
    CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id")
);

CREATE TABLE "SessionUploadLog" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "sessionId" TEXT NOT NULL,
    "userId" TEXT,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "error" TEXT,
    CONSTRAINT "SessionUploadLog_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE,
    CONSTRAINT "SessionUploadLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id")
);

-- Measurements
CREATE TABLE "StabilityMeasurement" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "sessionId" TEXT NOT NULL,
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
    "si" DOUBLE PRECISION NOT NULL,
    "accmag" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StabilityMeasurement_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE
);

CREATE TABLE "CanMeasurement" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "sessionId" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL,
    "engineRpm" DOUBLE PRECISION NOT NULL,
    "vehicleSpeed" DOUBLE PRECISION NOT NULL,
    "throttle" DOUBLE PRECISION,
    "brakePressure" DOUBLE PRECISION,
    "absActive" BOOLEAN,
    "espActive" BOOLEAN,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CanMeasurement_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE
);

CREATE TABLE "GpsMeasurement" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "sessionId" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "altitude" DOUBLE PRECISION,
    "speed" DOUBLE PRECISION,
    "satellites" INTEGER,
    "accuracy" DOUBLE PRECISION,
    "heading" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GpsMeasurement_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE
);
CREATE INDEX "GpsMeasurement_session_timestamp_idx" ON "GpsMeasurement"("sessionId", "timestamp");

CREATE TABLE "RotativoMeasurement" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "sessionId" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL,
    "state" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RotativoMeasurement_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE
);

CREATE TABLE "StabilityEvent" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "sessionId" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lon" DOUBLE PRECISION NOT NULL,
    "level" TEXT NOT NULL,
    "perc" INTEGER NOT NULL,
    "types" TEXT[] NOT NULL,
    "values" JSONB NOT NULL,
    "canData" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StabilityEvent_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE
);
CREATE INDEX "StabilityEvent_session_timestamp_idx" ON "StabilityEvent"("sessionId", "timestamp");

-- Parks & Zones
CREATE TABLE "Park" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "geometry" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Park_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE
);

CREATE TABLE "Zone" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "parkId" TEXT,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "geometry" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Zone_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE,
    CONSTRAINT "Zone_parkId_fkey" FOREIGN KEY ("parkId") REFERENCES "Park"("id")
);

CREATE TABLE "ZoneAudit" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "zoneId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changeType" TEXT NOT NULL,
    "oldValue" JSONB,
    "newValue" JSONB,
    CONSTRAINT "ZoneAudit_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "Zone"("id") ON DELETE CASCADE,
    CONSTRAINT "ZoneAudit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id")
);

CREATE TABLE "VehicleKPI" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "vehicleId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "clave2Minutes" INTEGER NOT NULL,
    "clave5Minutes" INTEGER NOT NULL,
    "eventsHigh" INTEGER NOT NULL,
    "eventsModerate" INTEGER NOT NULL,
    "timeOutOfPark" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VehicleKPI_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE
);
CREATE INDEX "VehicleKPI_vehicle_date_idx" ON "VehicleKPI"("vehicleId", "date");

CREATE TABLE "ParkKPI" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "parkId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "totalClave2" INTEGER NOT NULL,
    "totalClave5" INTEGER NOT NULL,
    "eventsHigh" INTEGER NOT NULL,
    "eventsModerate" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ParkKPI_parkId_fkey" FOREIGN KEY ("parkId") REFERENCES "Park"("id") ON DELETE CASCADE
);
CREATE INDEX "ParkKPI_park_date_idx" ON "ParkKPI"("parkId", "date");

-- Gestor de eventos
CREATE TABLE "GestorDeEvento" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "type" "EventType" NOT NULL,
    "status" "EventStatus" NOT NULL DEFAULT 'ACTIVE',
    "isPredefined" BOOLEAN NOT NULL DEFAULT FALSE,
    "autoEvaluate" BOOLEAN NOT NULL DEFAULT FALSE,
    "logicOperator" "EventLogicOperator" NOT NULL DEFAULT 'AND',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GestorDeEvento_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE,
    CONSTRAINT "GestorDeEvento_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id")
);

CREATE TABLE "GestorDeEventoVehicle" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "gestorDeEventoId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GestorDeEventoVehicle_gestor_fkey" FOREIGN KEY ("gestorDeEventoId") REFERENCES "GestorDeEvento"("id") ON DELETE CASCADE,
    CONSTRAINT "GestorDeEventoVehicle_vehicle_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX "GestorDeEventoVehicle_unique" ON "GestorDeEventoVehicle"("gestorDeEventoId", "vehicleId");

CREATE TABLE "EventCondition" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "eventId" TEXT NOT NULL,
    "type" "EventConditionType" NOT NULL,
    "variable" TEXT NOT NULL,
    "operator" "EventConditionOperator" NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "value2" DOUBLE PRECISION,
    "unit" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EventCondition_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "GestorDeEvento"("id") ON DELETE CASCADE
);

CREATE TABLE "EventTrigger" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "eventId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "sessionId" TEXT,
    "triggerType" "TriggerType" NOT NULL,
    "matchCount" INTEGER NOT NULL,
    "data" JSONB NOT NULL,
    "triggeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EventTrigger_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "GestorDeEvento"("id") ON DELETE CASCADE,
    CONSTRAINT "EventTrigger_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE,
    CONSTRAINT "EventTrigger_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE SET NULL,
    CONSTRAINT "EventTrigger_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id")
);
CREATE INDEX "EventTrigger_event_idx" ON "EventTrigger"("eventId", "triggeredAt");
CREATE INDEX "EventTrigger_vehicle_idx" ON "EventTrigger"("vehicleId", "triggeredAt");

CREATE TABLE "Event" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "type" "EventType" NOT NULL,
    "status" "EventStatus" NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Event_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE
);

-- Reports
CREATE TABLE "Report" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "requestedById" TEXT,
    "vehicleId" TEXT,
    "sessionId" TEXT,
    "reportType" "ReportType" NOT NULL DEFAULT 'PROFESSIONAL',
    "status" "ReportStatus" NOT NULL DEFAULT 'PENDING',
    "filePath" TEXT,
    "sizeBytes" INTEGER,
    "sha256" TEXT,
    "params" JSONB,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Report_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE,
    CONSTRAINT "Report_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id"),
    CONSTRAINT "Report_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id"),
    CONSTRAINT "Report_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id")
);

CREATE TABLE "InformeGenerado" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "reportId" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "metadata" JSONB,
    CONSTRAINT "InformeGenerado_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("id") ON DELETE CASCADE
);

CREATE TABLE "ArchivoSubido" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "sessionId" TEXT,
    "vehicleId" TEXT,
    "fileName" TEXT NOT NULL,
    "fileType" TEXT NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "errors" TEXT,
    "metadata" JSONB,
    CONSTRAINT "ArchivoSubido_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE,
    CONSTRAINT "ArchivoSubido_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id"),
    CONSTRAINT "ArchivoSubido_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
);

-- File Ingest
CREATE TABLE "FileIngest" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "vehicleId" TEXT,
    "sessionId" TEXT,
    "fileName" TEXT NOT NULL,
    "fileHash" TEXT,
    "fileType" "FileType" NOT NULL,
    "status" "IngestStatus" NOT NULL DEFAULT 'PENDING',
    "metadata" JSONB,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    CONSTRAINT "FileIngest_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE,
    CONSTRAINT "FileIngest_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id"),
    CONSTRAINT "FileIngest_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id")
);

-- Notifications
CREATE TABLE "Notification" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "message" TEXT NOT NULL,
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Notification_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE,
    CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE
);
