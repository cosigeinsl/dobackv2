-- ================================================================
-- MIGRACIÓN: Actualización del Sistema de Roles
-- Fecha: 22 octubre 2025
-- Objetivo: Unificar roles USER → MANAGER y añadir campos nuevos
-- ================================================================

-- ================================================================
-- PASO 1: Backup de seguridad
-- ================================================================
-- RECOMENDACIÓN: Hacer backup completo antes de ejecutar
-- pg_dump -U usuario -d dobacksoft_dev > backup_antes_migracion_roles.sql

-- ================================================================
-- PASO 2: Añadir nuevos campos a tabla User (si no existen)
-- ================================================================

-- Permisos adicionales
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'User' AND column_name = 'permissions'
  ) THEN
    ALTER TABLE "User" ADD COLUMN "permissions" TEXT[] DEFAULT '{}';
  END IF;
END $$;

-- Parques gestionados
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'User' AND column_name = 'managedParks'
  ) THEN
    ALTER TABLE "User" ADD COLUMN "managedParks" TEXT[] DEFAULT '{}';
  END IF;
END $$;

-- Último login
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'User' AND column_name = 'lastLoginAt'
  ) THEN
    ALTER TABLE "User" ADD COLUMN "lastLoginAt" TIMESTAMP;
  END IF;
END $$;

-- Última modificación de contraseña
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'User' AND column_name = 'passwordChangedAt'
  ) THEN
    ALTER TABLE "User" ADD COLUMN "passwordChangedAt" TIMESTAMP;
  END IF;
END $$;

-- Intentos fallidos de login
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'User' AND column_name = 'failedLoginAttempts'
  ) THEN
    ALTER TABLE "User" ADD COLUMN "failedLoginAttempts" INTEGER DEFAULT 0;
  END IF;
END $$;

-- Bloqueo temporal
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'User' AND column_name = 'lockedUntil'
  ) THEN
    ALTER TABLE "User" ADD COLUMN "lockedUntil" TIMESTAMP;
  END IF;
END $$;

-- ================================================================
-- PASO 3: Actualizar enum UserRole (añadir MANAGER, eliminar USER)
-- ================================================================

-- Crear enum temporal con todos los valores
CREATE TYPE "UserRole_new" AS ENUM ('ADMIN', 'MANAGER', 'OPERATOR', 'VIEWER');

-- Actualizar columna role a tipo temporal (convertir USER a MANAGER)
ALTER TABLE "User" 
  ALTER COLUMN "role" TYPE "UserRole_new" 
  USING (
    CASE 
      WHEN "role"::text = 'USER' THEN 'MANAGER'::text
      WHEN "role"::text = 'ADMIN' THEN 'ADMIN'::text
      WHEN "role"::text = 'OPERATOR' THEN 'OPERATOR'::text
      WHEN "role"::text = 'VIEWER' THEN 'VIEWER'::text
      ELSE 'VIEWER'::text  -- Default para valores desconocidos
    END::"UserRole_new"
  );

-- Eliminar enum antiguo
DROP TYPE IF EXISTS "UserRole";

-- Renombrar enum nuevo
ALTER TYPE "UserRole_new" RENAME TO "UserRole";

-- ================================================================
-- PASO 4: Actualizar el default de la columna role
-- ================================================================

ALTER TABLE "User" 
  ALTER COLUMN "role" SET DEFAULT 'VIEWER';

-- ================================================================
-- PASO 5: Crear índices para optimizar consultas
-- ================================================================

-- Índice compuesto para organización y rol
CREATE INDEX IF NOT EXISTS "User_organizationId_role_idx" 
  ON "User" ("organizationId", "role");

-- Índice para email (único, pero añadir si no existe)
CREATE INDEX IF NOT EXISTS "User_email_idx" 
  ON "User" ("email");

-- Índice para status
CREATE INDEX IF NOT EXISTS "User_status_idx" 
  ON "User" ("status");

-- Índice para lastLoginAt (para auditoría)
CREATE INDEX IF NOT EXISTS "User_lastLoginAt_idx" 
  ON "User" ("lastLoginAt" DESC NULLS LAST);

-- ================================================================
-- PASO 6: Registrar en log de auditoría
-- ================================================================

INSERT INTO "LogAuditoria" (
  "id",
  "userId",
  "action",
  "entityType",
  "entityId",
  "changes",
  "timestamp"
)
SELECT 
  gen_random_uuid(),
  id,
  'ROLE_MIGRATION',
  'User',
  id,
  jsonb_build_object(
    'oldRole', 'USER',
    'newRole', 'MANAGER',
    'reason', 'Sistema de roles actualizado - USER convertido a MANAGER',
    'migrationDate', NOW(),
    'organizationId', "organizationId"
  ),
  NOW()
FROM "User"
WHERE "role" = 'MANAGER'
  AND "organizationId" IS NOT NULL
  AND "organizationId" != '';

-- ================================================================
-- PASO 7: Validación post-migración
-- ================================================================

-- Verificar distribución de roles
SELECT 
  role,
  COUNT(*) as total_usuarios,
  COUNT(CASE WHEN "organizationId" IS NOT NULL THEN 1 END) as con_organizacion,
  COUNT(CASE WHEN "organizationId" IS NULL THEN 1 END) as sin_organizacion,
  COUNT(CASE WHEN status = 'ACTIVE' THEN 1 END) as activos,
  COUNT(CASE WHEN status != 'ACTIVE' THEN 1 END) as inactivos
FROM "User"
GROUP BY role
ORDER BY role;

-- Verificar que no quedan roles USER
SELECT COUNT(*) as usuarios_con_rol_user
FROM "User"
WHERE "role"::text = 'USER';
-- ☝️ Debe devolver 0

-- Verificar usuarios MANAGER sin organización (posible problema)
SELECT 
  id,
  email,
  name,
  role,
  "organizationId",
  status
FROM "User"
WHERE role = 'MANAGER'
  AND ("organizationId" IS NULL OR "organizationId" = '');
-- ☝️ Idealmente debe devolver 0 filas

-- Verificar nuevos campos
SELECT 
  COUNT(*) as total,
  COUNT("permissions") as con_permissions,
  COUNT("managedParks") as con_managed_parks,
  COUNT("lastLoginAt") as con_last_login,
  COUNT("failedLoginAttempts") as con_failed_attempts
FROM "User";

-- ================================================================
-- PASO 8: Script de rollback (si algo sale mal)
-- ================================================================

-- SOLO EJECUTAR SI HAY PROBLEMAS Y NECESITAS REVERTIR

/*
-- Rollback: Restaurar USER desde MANAGER
UPDATE "User"
SET role = 'USER'::text::"UserRole"
WHERE role = 'MANAGER'
  AND "organizationId" IS NOT NULL;

-- Eliminar campos nuevos
ALTER TABLE "User" DROP COLUMN IF EXISTS "permissions";
ALTER TABLE "User" DROP COLUMN IF EXISTS "managedParks";
ALTER TABLE "User" DROP COLUMN IF EXISTS "lastLoginAt";
ALTER TABLE "User" DROP COLUMN IF EXISTS "passwordChangedAt";
ALTER TABLE "User" DROP COLUMN IF EXISTS "failedLoginAttempts";
ALTER TABLE "User" DROP COLUMN IF EXISTS "lockedUntil";

-- Restaurar enum original
DROP TYPE "UserRole";
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'USER', 'OPERATOR', 'VIEWER');
ALTER TABLE "User" ALTER COLUMN "role" TYPE "UserRole" USING role::text::"UserRole";
ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'USER';
*/

-- ================================================================
-- FIN DE LA MIGRACIÓN
-- ================================================================

-- Mensaje de éxito
DO $$
BEGIN
  RAISE NOTICE '✅ Migración completada con éxito';
  RAISE NOTICE 'Roles actualizados: USER → MANAGER';
  RAISE NOTICE 'Nuevos campos añadidos: permissions, managedParks, lastLoginAt, etc.';
  RAISE NOTICE 'Índices creados para optimización';
END $$;

