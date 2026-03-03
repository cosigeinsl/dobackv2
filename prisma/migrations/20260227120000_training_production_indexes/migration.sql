-- Training production readiness: composite indexes for Session and TrainingKiosk
-- CreateIndex
CREATE INDEX IF NOT EXISTS "idx_session_org_trainingstatus_starttime" ON "Session"("organizationId", "trainingStatus", "startTime" DESC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "idx_session_org_student_starttime" ON "Session"("organizationId", "trainingStudentId", "startTime" DESC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "idx_session_org_route_starttime" ON "Session"("organizationId", "trainingRouteId", "startTime" DESC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "idx_training_kiosk_vehicle" ON "TrainingKiosk"("vehicleId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "idx_training_kiosk_active" ON "TrainingKiosk"("active");
