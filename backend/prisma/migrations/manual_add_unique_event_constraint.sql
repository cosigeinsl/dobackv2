-- Migration Manual: Add Unique Event Constraint
-- Fecha: 2026-01-13
-- Fase -1: Prevenir eventos duplicados

-- IMPORTANTE: Ejecutar SOLO si el constraint no existe
-- Verificar primero:
-- SELECT constraint_name FROM information_schema.table_constraints 
-- WHERE table_name = 'stability_events' AND constraint_name = 'unique_event_per_session';

-- Si devuelve resultado, el constraint ya existe (NO ejecutar)
-- Si está vacío, ejecutar este SQL:

DO $$ 
BEGIN
    -- Verificar si el constraint ya existe
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.table_constraints 
        WHERE constraint_name = 'unique_event_per_session' 
        AND table_name = 'stability_events'
    ) THEN
        -- Añadir constraint único
        ALTER TABLE stability_events 
        ADD CONSTRAINT unique_event_per_session 
        UNIQUE (session_id, timestamp, type);
        
        RAISE NOTICE 'Constraint unique_event_per_session creado exitosamente';
    ELSE
        RAISE NOTICE 'Constraint unique_event_per_session ya existe, no se aplica cambio';
    END IF;
END $$;

-- Verificar que se creó correctamente
SELECT 
    constraint_name, 
    constraint_type
FROM information_schema.table_constraints 
WHERE table_name = 'stability_events' 
AND constraint_name = 'unique_event_per_session';

-- Output esperado:
-- constraint_name             | constraint_type
-- unique_event_per_session    | UNIQUE
