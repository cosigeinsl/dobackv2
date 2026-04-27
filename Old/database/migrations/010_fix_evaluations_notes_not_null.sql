-- ========================================
-- Migration 010: Hacer campo notes obligatorio en evaluations
-- ========================================
-- PROBLEMA: El campo notes permite NULL pero el backend lo valida como obligatorio
-- SOLUCIÓN: Actualizar registros existentes y hacer el campo NOT NULL
-- Autor: Sistema DobackSoft - Corrección de Seguridad
-- Fecha: 2026-01-13

-- ============================================
-- FASE 1: VERIFICACIÓN Y PREPARACIÓN
-- ============================================

DO $$
DECLARE
    null_count INTEGER;
BEGIN
    -- Contar registros con notes NULL
    SELECT COUNT(*) INTO null_count
    FROM evaluations
    WHERE notes IS NULL;

    RAISE NOTICE '📊 Registros con notes NULL encontrados: %', null_count;
    
    IF null_count > 0 THEN
        RAISE NOTICE '⚠️  Se actualizarán % registros con valor por defecto', null_count;
    ELSE
        RAISE NOTICE '✅ No hay registros con notes NULL';
    END IF;
END $$;

-- ============================================
-- FASE 2: ACTUALIZAR REGISTROS EXISTENTES
-- ============================================

-- Actualizar registros con notes NULL a un valor por defecto
-- Usamos un texto descriptivo que indica que falta información
UPDATE evaluations
SET notes = CASE
    WHEN status = 'aprobado' THEN 'Sesión aprobada. Comentarios no registrados en el sistema anterior.'
    WHEN status = 'mejorable' THEN 'Sesión mejorable. Comentarios no registrados en el sistema anterior.'
    WHEN status = 'suspendido' THEN 'Sesión no aprobada. Comentarios no registrados en el sistema anterior.'
    ELSE 'Comentarios no registrados en el sistema anterior.'
END
WHERE notes IS NULL;

-- Verificar actualización
DO $$
DECLARE
    updated_count INTEGER;
BEGIN
    GET DIAGNOSTICS updated_count = ROW_COUNT;
    
    IF updated_count > 0 THEN
        RAISE NOTICE '✅ % registros actualizados con valor por defecto', updated_count;
    ELSE
        RAISE NOTICE '✅ No fue necesario actualizar registros';
    END IF;
END $$;

-- ============================================
-- FASE 3: ALTERAR ESTRUCTURA DE TABLA
-- ============================================

-- Hacer el campo notes obligatorio
ALTER TABLE evaluations
ALTER COLUMN notes SET NOT NULL;

-- Actualizar comentario de la columna
COMMENT ON COLUMN evaluations.notes IS 'Comentarios del instructor (obligatorio desde migración 010)';

-- ============================================
-- FASE 4: VERIFICACIÓN FINAL
-- ============================================

DO $$
DECLARE
    null_count_final INTEGER;
    total_count INTEGER;
    column_nullable TEXT;
BEGIN
    -- Verificar que no quedan NULL
    SELECT COUNT(*) INTO null_count_final
    FROM evaluations
    WHERE notes IS NULL;

    -- Obtener total de registros
    SELECT COUNT(*) INTO total_count
    FROM evaluations;

    -- Verificar que la columna es NOT NULL en el esquema
    SELECT is_nullable INTO column_nullable
    FROM information_schema.columns
    WHERE table_name = 'evaluations' 
    AND column_name = 'notes';

    RAISE NOTICE '================================';
    RAISE NOTICE 'VERIFICACIÓN DE MIGRACIÓN 010';
    RAISE NOTICE '================================';
    RAISE NOTICE '📊 Total de evaluaciones: %', total_count;
    RAISE NOTICE '📊 Registros con notes NULL: %', null_count_final;
    RAISE NOTICE '📊 Columna is_nullable: %', column_nullable;
    
    IF null_count_final = 0 AND column_nullable = 'NO' THEN
        RAISE NOTICE '✅ MIGRACIÓN 010 COMPLETADA EXITOSAMENTE';
        RAISE NOTICE '✅ Campo notes es ahora obligatorio (NOT NULL)';
        RAISE NOTICE '✅ Todos los registros tienen notas válidas';
    ELSE
        RAISE EXCEPTION '❌ ERROR: La migración no se completó correctamente';
    END IF;
    
    RAISE NOTICE '================================';
END $$;

-- ============================================
-- DOCUMENTACIÓN
-- ============================================

-- Registro de cambio en tabla de metadatos (si existe)
-- Si no existe la tabla de migraciones, esta sección simplemente se omite
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_name = 'migrations'
    ) THEN
        INSERT INTO migrations (version, description, applied_at)
        VALUES (
            '010',
            'Hacer campo notes obligatorio en evaluations',
            NOW()
        )
        ON CONFLICT (version) DO NOTHING;
        
        RAISE NOTICE '✅ Migración registrada en tabla de metadatos';
    END IF;
EXCEPTION
    WHEN OTHERS THEN
        -- Si la tabla no existe o tiene otra estructura, continuar sin error
        RAISE NOTICE 'ℹ️  Tabla migrations no disponible, continuando...';
END $$;
