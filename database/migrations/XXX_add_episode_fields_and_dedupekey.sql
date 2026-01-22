-- Migration: Add Episode Fields and DedupeKey
-- Fecha: 2026-01-22
-- Fase 4: Añadir campos de episodio y dedupeKey para detector event-based

-- IMPORTANTE: Ejecutar SOLO si los campos no existen
-- Verificar primero:
-- SELECT column_name FROM information_schema.columns 
-- WHERE table_name = 'stability_events' AND column_name = 'dedupeKey';

-- Si devuelve resultado, el campo ya existe (NO ejecutar)
-- Si está vacío, ejecutar este SQL:

DO $$ 
BEGIN
    -- 1. Añadir campo dedupeKey si no existe
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_name = 'stability_events' 
        AND column_name = 'dedupeKey'
    ) THEN
        ALTER TABLE stability_events 
        ADD COLUMN "dedupeKey" TEXT;
        
        RAISE NOTICE 'Campo dedupeKey añadido exitosamente';
    ELSE
        RAISE NOTICE 'Campo dedupeKey ya existe, no se aplica cambio';
    END IF;

    -- 2. Eliminar constraint antiguo si existe
    IF EXISTS (
        SELECT 1 
        FROM information_schema.table_constraints 
        WHERE constraint_name = 'unique_event_per_session' 
        AND table_name = 'stability_events'
    ) THEN
        ALTER TABLE stability_events 
        DROP CONSTRAINT unique_event_per_session;
        
        RAISE NOTICE 'Constraint unique_event_per_session eliminado';
    ELSE
        RAISE NOTICE 'Constraint unique_event_per_session no existe';
    END IF;

    -- 3. Crear nuevo constraint con dedupeKey
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.table_constraints 
        WHERE constraint_name = 'unique_event_per_session_dedup' 
        AND table_name = 'stability_events'
    ) THEN
        -- Primero, crear índice en dedupeKey si no existe
        IF NOT EXISTS (
            SELECT 1 
            FROM pg_indexes 
            WHERE indexname = 'idx_stability_events_dedupekey'
        ) THEN
            CREATE INDEX idx_stability_events_dedupekey ON stability_events("dedupeKey");
        END IF;

        -- Crear constraint único (permite NULLs, pero no duplicados cuando hay valor)
        ALTER TABLE stability_events 
        ADD CONSTRAINT unique_event_per_session_dedup 
        UNIQUE (session_id, "dedupeKey");
        
        RAISE NOTICE 'Constraint unique_event_per_session_dedup creado exitosamente';
    ELSE
        RAISE NOTICE 'Constraint unique_event_per_session_dedup ya existe, no se aplica cambio';
    END IF;
END $$;

-- Verificar que se creó correctamente
SELECT 
    constraint_name, 
    constraint_type
FROM information_schema.table_constraints 
WHERE table_name = 'stability_events' 
AND constraint_name IN ('unique_event_per_session_dedup');

-- Verificar índice
SELECT 
    indexname,
    indexdef
FROM pg_indexes 
WHERE tablename = 'stability_events' 
AND indexname = 'idx_stability_events_dedupekey';

-- Output esperado:
-- constraint_name                    | constraint_type
-- unique_event_per_session_dedup    | UNIQUE
--
-- indexname                          | indexdef
-- idx_stability_events_dedupekey      | CREATE INDEX ... ON stability_events ("dedupeKey")
