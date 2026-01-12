-- ============================================
-- MIGRACIÓN MANUAL: DailyKPI y speed_violations
-- ============================================
-- Creado: 03/11/2025
-- Propósito: Añadir tabla daily_kpi y actualizar speed_violations
-- ============================================

\echo ''
\echo '========================================'
\echo '   APLICANDO CAMBIOS DE SCHEMA'
\echo '========================================'
\echo ''

-- 1. CREAR TABLA daily_kpi
\echo '1. Creando tabla daily_kpi...'

CREATE TABLE IF NOT EXISTS daily_kpi (
    id VARCHAR NOT NULL DEFAULT gen_random_uuid(),
    "vehicleId" VARCHAR NOT NULL,
    "organizationId" VARCHAR NOT NULL,
    date DATE NOT NULL,
    "totalTimeInPark" INTEGER NOT NULL DEFAULT 0,
    "totalTimeInWorkshop" INTEGER NOT NULL DEFAULT 0,
    "totalTimeOperational" INTEGER NOT NULL DEFAULT 0,
    "totalDistanceKm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalEvents" INTEGER NOT NULL DEFAULT 0,
    "clave0Minutes" INTEGER NOT NULL DEFAULT 0,
    "clave1Minutes" INTEGER NOT NULL DEFAULT 0,
    "clave2Minutes" INTEGER NOT NULL DEFAULT 0,
    "clave3Minutes" INTEGER NOT NULL DEFAULT 0,
    "clave4Minutes" INTEGER NOT NULL DEFAULT 0,
    "clave5Minutes" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT daily_kpi_pkey PRIMARY KEY (id),
    CONSTRAINT daily_kpi_vehicleId_date_key UNIQUE ("vehicleId", date)
);

\echo '   ✓ Tabla daily_kpi creada'

-- 2. CREAR ÍNDICES para daily_kpi
\echo '2. Creando índices para daily_kpi...'

CREATE INDEX IF NOT EXISTS idx_daily_kpi_vehicle ON daily_kpi("vehicleId");
CREATE INDEX IF NOT EXISTS idx_daily_kpi_organization ON daily_kpi("organizationId");
CREATE INDEX IF NOT EXISTS idx_daily_kpi_date ON daily_kpi(date);

\echo '   ✓ Índices creados'

-- 3. CREAR FOREIGN KEYS para daily_kpi
\echo '3. Creando foreign keys para daily_kpi...'

ALTER TABLE daily_kpi 
    ADD CONSTRAINT daily_kpi_vehicleId_fkey 
    FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"(id) 
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE daily_kpi 
    ADD CONSTRAINT daily_kpi_organizationId_fkey 
    FOREIGN KEY ("organizationId") REFERENCES "Organization"(id) 
    ON DELETE RESTRICT ON UPDATE CASCADE;

\echo '   ✓ Foreign keys creadas'

-- 4. VERIFICAR si speed_violations tiene datos
\echo '4. Verificando datos en speed_violations...'

DO $$
DECLARE
    row_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO row_count FROM speed_violations;
    RAISE NOTICE 'Registros en speed_violations: %', row_count;
    
    IF row_count > 0 THEN
        RAISE NOTICE '⚠️  Hay % registros. Se eliminarán porque no tienen vehicleId/organizationId', row_count;
        TRUNCATE TABLE speed_violations;
        RAISE NOTICE '✓ Tabla speed_violations limpiada';
    ELSE
        RAISE NOTICE '✓ Tabla vacía, continuando...';
    END IF;
END $$;

-- 5. AÑADIR COLUMNAS a speed_violations
\echo '5. Añadiendo columnas a speed_violations...'

ALTER TABLE speed_violations 
    ADD COLUMN IF NOT EXISTS "vehicleId" VARCHAR;

ALTER TABLE speed_violations 
    ADD COLUMN IF NOT EXISTS "organizationId" VARCHAR;

ALTER TABLE speed_violations 
    ADD COLUMN IF NOT EXISTS confidence VARCHAR;

ALTER TABLE speed_violations 
    ADD COLUMN IF NOT EXISTS source VARCHAR;

\echo '   ✓ Columnas añadidas'

-- 6. HACER COLUMNAS NOT NULL (solo si la tabla está vacía)
\echo '6. Configurando columnas como NOT NULL...'

ALTER TABLE speed_violations 
    ALTER COLUMN "vehicleId" SET NOT NULL;

ALTER TABLE speed_violations 
    ALTER COLUMN "organizationId" SET NOT NULL;

\echo '   ✓ Columnas configuradas'

-- 7. CREAR FOREIGN KEYS para speed_violations
\echo '7. Creando foreign keys para speed_violations...'

ALTER TABLE speed_violations 
    ADD CONSTRAINT speed_violations_sessionId_fkey 
    FOREIGN KEY ("sessionId") REFERENCES "Session"(id) 
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE speed_violations 
    ADD CONSTRAINT speed_violations_vehicleId_fkey 
    FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"(id) 
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE speed_violations 
    ADD CONSTRAINT speed_violations_organizationId_fkey 
    FOREIGN KEY ("organizationId") REFERENCES "Organization"(id) 
    ON DELETE RESTRICT ON UPDATE CASCADE;

\echo '   ✓ Foreign keys creadas'

-- 8. CREAR ÍNDICES ADICIONALES para speed_violations
\echo '8. Creando índices adicionales...'

CREATE INDEX IF NOT EXISTS idx_speed_violations_vehicle ON speed_violations("vehicleId");
CREATE INDEX IF NOT EXISTS idx_speed_violations_organization ON speed_violations("organizationId");

\echo '   ✓ Índices adicionales creados'

-- 9. VERIFICACIÓN FINAL
\echo ''
\echo '9. Verificación final...'

\echo ''
\echo 'Tabla daily_kpi:'
SELECT 
    COUNT(*) as registros,
    (SELECT COUNT(*) FROM information_schema.table_constraints 
     WHERE table_name = 'daily_kpi' AND constraint_type = 'FOREIGN KEY') as foreign_keys,
    (SELECT COUNT(*) FROM pg_indexes WHERE tablename = 'daily_kpi') as indices
FROM daily_kpi;

\echo ''
\echo 'Tabla speed_violations:'
SELECT 
    COUNT(*) as registros,
    (SELECT COUNT(*) FROM information_schema.table_constraints 
     WHERE table_name = 'speed_violations' AND constraint_type = 'FOREIGN KEY') as foreign_keys,
    (SELECT COUNT(*) FROM pg_indexes WHERE tablename = 'speed_violations') as indices
FROM speed_violations;

\echo ''
\echo '========================================'
\echo '   ✅ MIGRACIÓN COMPLETADA'
\echo '========================================'
\echo ''
\echo 'PRÓXIMOS PASOS:'
\echo '  1. Detener backend (Ctrl+C)'
\echo '  2. Ejecutar: npx prisma generate'
\echo '  3. Reiniciar backend con: .\iniciar.ps1'
\echo ''





















