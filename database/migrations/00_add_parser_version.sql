-- ============================================
-- 00_add_parser_version.sql
-- Añade y normaliza parser_version en Session
-- Idempotente + verificación final
-- ============================================

BEGIN;

-- 1) Añadir columna si no existe
ALTER TABLE "Session"
  ADD COLUMN IF NOT EXISTS parser_version INTEGER NOT NULL DEFAULT 1;

COMMENT ON COLUMN "Session".parser_version IS
  '1 = sesiones procesadas con parser v1 (sin fix x100); 2 = parser v2 (con fix x100)';

-- 2) Normalizar nulos (si los hubiera) a 1
UPDATE "Session" SET parser_version = 1 WHERE parser_version IS NULL;

COMMIT;

-- Verificación
SELECT parser_version, COUNT(*) AS sessions
FROM "Session"
GROUP BY parser_version
ORDER BY parser_version;

