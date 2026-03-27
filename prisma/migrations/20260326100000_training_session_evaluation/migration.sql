-- CreateEnum
CREATE TYPE "TrainingSessionStatus" AS ENUM ('OPEN', 'RUNNING', 'CLOSED', 'EVALUATED', 'INVALIDATED');

-- CreateEnum
CREATE TYPE "TrainingIdentityMethod" AS ENUM ('RFID_UID', 'WEBFLEET_DRIVER');

-- CreateEnum
CREATE TYPE "EvaluationResult" AS ENUM ('APTO', 'SUSPENSO', 'PENDING');

-- CreateEnum
CREATE TYPE "EvaluationSource" AS ENUM ('AUTOMATIC', 'MANUAL_OVERRIDE');

-- AlterTable
ALTER TABLE "TrainingUser" ADD COLUMN     "webfleetDriverId" TEXT,
ADD COLUMN     "webfleetDriverNumber" TEXT;

-- CreateTable
CREATE TABLE "training_sessions" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "status" "TrainingSessionStatus" NOT NULL DEFAULT 'OPEN',
    "startedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "identityMethod" "TrainingIdentityMethod" NOT NULL DEFAULT 'RFID_UID',
    "webfleetDriverId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "training_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_evaluations" (
    "id" TEXT NOT NULL,
    "trainingSessionId" TEXT NOT NULL,
    "evaluatedAt" TIMESTAMP(3) NOT NULL,
    "rulesVersion" INTEGER NOT NULL DEFAULT 1,
    "rulesSnapshot" JSONB NOT NULL,
    "inputSnapshot" JSONB NOT NULL,
    "result" "EvaluationResult" NOT NULL,
    "resultDetail" JSONB NOT NULL,
    "evaluatedBy" "EvaluationSource" NOT NULL DEFAULT 'AUTOMATIC',
    "overriddenBy" TEXT,
    "overrideReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "session_evaluations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "training_sessions_sessionId_key" ON "training_sessions"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "session_evaluations_trainingSessionId_key" ON "session_evaluations"("trainingSessionId");

-- AddForeignKey
ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "TrainingUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "TrainingRoute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_evaluations" ADD CONSTRAINT "session_evaluations_trainingSessionId_fkey" FOREIGN KEY ("trainingSessionId") REFERENCES "training_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_evaluations" ADD CONSTRAINT "session_evaluations_overriddenBy_fkey" FOREIGN KEY ("overriddenBy") REFERENCES "TrainingUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;
