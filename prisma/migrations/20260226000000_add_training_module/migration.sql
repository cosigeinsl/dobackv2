-- CreateEnum (safe)
DO $$ BEGIN
    CREATE TYPE "TrainingRole" AS ENUM ('ALUMNO', 'INSTRUCTOR', 'ADMIN_TRAINING');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "TrainingStatus" AS ENUM ('RUNNING', 'FINISHED', 'PROCESSED', 'ERROR', 'INVALIDATED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "TrainingAuditAction" AS ENUM ('RFID_LOGIN_OK', 'RFID_LOGIN_FAIL', 'DEV_LOGIN_USED', 'SESSION_START', 'SESSION_FINISH', 'SESSION_PROCESSED', 'SESSION_ERROR', 'SESSION_ALREADY_PROCESSED', 'PDF_GENERATED', 'SESSION_INVALIDATED', 'REPROCESS_REQUESTED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- CreateTable
CREATE TABLE "TrainingUser" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "role" "TrainingRole" NOT NULL,
    "displayName" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrainingUser_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingRfidCard" (
    "id" TEXT NOT NULL,
    "uid" TEXT NOT NULL,
    "trainingUserId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrainingRfidCard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingRoute" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrainingRoute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingAuditLog" (
    "id" TEXT NOT NULL,
    "action" "TrainingAuditAction" NOT NULL,
    "actorTrainingUserId" TEXT,
    "sessionId" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrainingAuditLog_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "Session" ADD COLUMN IF NOT EXISTS "trainingRouteId" TEXT;
ALTER TABLE "Session" ADD COLUMN IF NOT EXISTS "trainingStudentId" TEXT;
ALTER TABLE "Session" ADD COLUMN IF NOT EXISTS "trainingStatus" "TrainingStatus";
ALTER TABLE "Session" ADD COLUMN IF NOT EXISTS "trainingInvalidatedAt" TIMESTAMP(3);
ALTER TABLE "Session" ADD COLUMN IF NOT EXISTS "trainingInvalidatedById" TEXT;
ALTER TABLE "Session" ADD COLUMN IF NOT EXISTS "trainingInvalidationReason" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "TrainingRfidCard_uid_key" ON "TrainingRfidCard"("uid");

-- CreateIndex
CREATE UNIQUE INDEX "TrainingRoute_code_key" ON "TrainingRoute"("code");

-- CreateIndex
CREATE UNIQUE INDEX "TrainingUser_organizationId_identifier_key" ON "TrainingUser"("organizationId", "identifier");

-- CreateIndex
CREATE INDEX "TrainingUser_organizationId_idx" ON "TrainingUser"("organizationId");

-- CreateIndex
CREATE INDEX "TrainingUser_organizationId_role_idx" ON "TrainingUser"("organizationId", "role");

-- CreateIndex
CREATE INDEX "TrainingRfidCard_trainingUserId_idx" ON "TrainingRfidCard"("trainingUserId");

-- CreateIndex
CREATE INDEX "TrainingRoute_code_idx" ON "TrainingRoute"("code");

-- CreateIndex
CREATE INDEX "TrainingAuditLog_action_idx" ON "TrainingAuditLog"("action");

-- CreateIndex
CREATE INDEX "TrainingAuditLog_sessionId_idx" ON "TrainingAuditLog"("sessionId");

-- CreateIndex
CREATE INDEX "TrainingAuditLog_createdAt_idx" ON "TrainingAuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "idx_session_training_route_student" ON "Session"("trainingRouteId", "trainingStudentId");

-- AddForeignKey
ALTER TABLE "TrainingUser" ADD CONSTRAINT "TrainingUser_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingRfidCard" ADD CONSTRAINT "TrainingRfidCard_trainingUserId_fkey" FOREIGN KEY ("trainingUserId") REFERENCES "TrainingUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingAuditLog" ADD CONSTRAINT "TrainingAuditLog_actorTrainingUserId_fkey" FOREIGN KEY ("actorTrainingUserId") REFERENCES "TrainingUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_trainingRouteId_fkey" FOREIGN KEY ("trainingRouteId") REFERENCES "TrainingRoute"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_trainingStudentId_fkey" FOREIGN KEY ("trainingStudentId") REFERENCES "TrainingUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_trainingInvalidatedById_fkey" FOREIGN KEY ("trainingInvalidatedById") REFERENCES "TrainingUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;
