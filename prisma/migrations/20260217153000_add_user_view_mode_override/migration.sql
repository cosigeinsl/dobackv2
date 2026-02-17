-- Permite definir un modo de vista por usuario (override de organización)
ALTER TABLE "users"
ADD COLUMN IF NOT EXISTS "viewModeOverride" TEXT;
