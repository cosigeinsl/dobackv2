-- DropIndex: remove unique constraint from session_evaluations.trainingSessionId
-- SessionEvaluation is append-only: multiple rows per training session are allowed.
-- The most recent row (by createdAt DESC) is the active evaluation.
DROP INDEX IF EXISTS "session_evaluations_trainingSessionId_key";

-- AlterTable: drop unique constraint via ALTER TABLE (belt + suspenders)
ALTER TABLE "session_evaluations" DROP CONSTRAINT IF EXISTS "session_evaluations_trainingSessionId_key";

-- CreateIndex: non-unique index for foreign key performance
CREATE INDEX IF NOT EXISTS "session_evaluations_trainingSessionId_idx" ON "session_evaluations"("trainingSessionId");

-- AlterEnum: add SESSION_EVALUATION_OVERRIDDEN to TrainingAuditAction
ALTER TYPE "TrainingAuditAction" ADD VALUE IF NOT EXISTS 'SESSION_EVALUATION_OVERRIDDEN';
