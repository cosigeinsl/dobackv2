-- Add DEFAULT gen_random_uuid() to id columns (migration 20260226 created tables without it)
ALTER TABLE "TrainingAuditLog" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "TrainingUser" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "TrainingRfidCard" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
ALTER TABLE "TrainingRoute" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
