-- Migración: Añadir campo SIF (Índice de Estabilidad Frontal)
-- Fecha: 2025-01-XX
-- Descripción: Añade el campo sif a la tabla StabilityMeasurement para almacenar el Índice de Estabilidad Frontal

-- Verificar si la columna ya existe antes de añadirla
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_name = 'StabilityMeasurement' 
        AND column_name = 'sif'
    ) THEN
        ALTER TABLE "StabilityMeasurement" 
        ADD COLUMN sif FLOAT NULL;
        
        COMMENT ON COLUMN "StabilityMeasurement".sif IS 'Índice de Estabilidad Frontal (SIF) - calculado: 1 - k1 * (phi1F / phi1critF). Rango: 0-1, donde 1 = estable, 0 = vuelco frontal inminente';
        
        RAISE NOTICE 'Columna sif añadida exitosamente a StabilityMeasurement';
    ELSE
        RAISE NOTICE 'La columna sif ya existe en StabilityMeasurement';
    END IF;
END $$;
