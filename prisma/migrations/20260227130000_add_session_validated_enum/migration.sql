-- Añadir SESSION_VALIDATED al enum TrainingAuditAction
ALTER TYPE "TrainingAuditAction" ADD VALUE IF NOT EXISTS 'SESSION_VALIDATED';
