-- Permite definir un modo de vista por usuario (override de organización)
-- En este proyecto Prisma mapea el modelo User a la tabla "User" (sin @@map)
ALTER TABLE "User"
ADD COLUMN IF NOT EXISTS "viewModeOverride" TEXT;
