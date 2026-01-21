-- ========================================================================
-- MIGRACIÓN 009: Añadir campos de dirección de curvas y aceleraciones
-- ========================================================================
-- Fecha: 2026-01-13
-- Descripción: Aprovecha datos del firmware Doback ya disponibles
--              para enriquecer eventos con dirección de maniobras
-- ========================================================================

-- Añadir nuevos campos a stability_events
ALTER TABLE stability_events 
  ADD COLUMN IF NOT EXISTS turn_direction VARCHAR(10),
  ADD COLUMN IF NOT EXISTS lateral_accel FLOAT,
  ADD COLUMN IF NOT EXISTS longitudinal_accel FLOAT,
  ADD COLUMN IF NOT EXISTS vertical_accel FLOAT,
  ADD COLUMN IF NOT EXISTS angular_velocity FLOAT;

-- Comentarios para documentar
COMMENT ON COLUMN stability_events.turn_direction IS 'Dirección de la curva/maniobra: derecha|izquierda|frontal|recto (calculado desde ax)';
COMMENT ON COLUMN stability_events.lateral_accel IS 'Aceleración lateral (ax) en m/s²';
COMMENT ON COLUMN stability_events.longitudinal_accel IS 'Aceleración longitudinal (ay) en m/s² - frenadas/aceleraciones';
COMMENT ON COLUMN stability_events.vertical_accel IS 'Aceleración vertical (az) en m/s² - impactos/baches';
COMMENT ON COLUMN stability_events.angular_velocity IS 'Magnitud velocidad angular total sqrt(gx²+gy²+gz²) en °/s';

-- Índice para filtrar por dirección de curva
CREATE INDEX IF NOT EXISTS idx_stability_events_turn_direction 
  ON stability_events(turn_direction) 
  WHERE turn_direction IS NOT NULL;

-- Índice compuesto para análisis de puntos negros por tipo
CREATE INDEX IF NOT EXISTS idx_stability_events_type_direction 
  ON stability_events(type, turn_direction) 
  WHERE turn_direction IS NOT NULL;

-- ========================================================================
-- BACKFILL: Calcular dirección para eventos existentes
-- ========================================================================
-- Solo para eventos que tengan datos de estabilidad correlacionados
--
-- NOTA: Umbrales en m/s² (unidad canónica del backend)
-- - MIN_TURN: 0.5 m/s² (equivalente a 50 mg)
-- - MIN_FRONTAL: 2.0 m/s² (equivalente a 200 mg)
-- Ver: backend/src/utils/unitsConfig.ts LATERAL_ACCEL_THRESHOLDS_MS2
--
-- DETECCIÓN AUTOMÁTICA DE UNIDADES:
-- - Si |ax| > 10: asume que está en mg (valores típicos: 50-2000 mg)
-- - Si |ax| <= 10: asume que está en m/s² (valores típicos: 0.5-20 m/s²)
-- - Conversión: mg / 100 = m/s² (1g = 9.81 m/s² ≈ 100 mg)
--
-- IMPORTANTE: Esta lógica es compatible con ambos formatos históricos.
-- Los eventos nuevos siempre usan m/s² (unidad canónica).

DO $$
DECLARE
  eventos_actualizados INTEGER := 0;
BEGIN
  -- Actualizar dirección basándose en el campo ax de los detalles JSON (si existe)
  -- Convierte automáticamente de mg a m/s² si es necesario (valores > 10 indican mg)
  UPDATE stability_events e
  SET 
    turn_direction = CASE
      -- Convertir ax a m/s² si está en mg, luego usar umbrales en m/s²
      WHEN (CASE 
        WHEN ABS((details->>'ax')::FLOAT) > 10 THEN (details->>'ax')::FLOAT / 100.0
        ELSE (details->>'ax')::FLOAT
      END) > 0.5 THEN 'derecha'
      WHEN (CASE 
        WHEN ABS((details->>'ax')::FLOAT) > 10 THEN (details->>'ax')::FLOAT / 100.0
        ELSE (details->>'ax')::FLOAT
      END) < -0.5 THEN 'izquierda'
      WHEN ABS(CASE 
        WHEN ABS((details->>'ax')::FLOAT) > 10 THEN (details->>'ax')::FLOAT / 100.0
        ELSE (details->>'ax')::FLOAT
      END) <= 0.5 AND ABS(CASE 
        WHEN ABS((details->>'ay')::FLOAT) > 10 THEN (details->>'ay')::FLOAT / 100.0
        ELSE (details->>'ay')::FLOAT
      END) > 2.0 THEN 'frontal'
      ELSE 'recto'
    END,
    lateral_accel = CASE 
      WHEN ABS((details->>'ax')::FLOAT) > 10 THEN (details->>'ax')::FLOAT / 100.0  -- Convertir mg a m/s²
      ELSE (details->>'ax')::FLOAT  -- Ya está en m/s²
    END,
    longitudinal_accel = CASE 
      WHEN ABS((details->>'ay')::FLOAT) > 10 THEN (details->>'ay')::FLOAT / 100.0  -- Convertir mg a m/s²
      ELSE (details->>'ay')::FLOAT  -- Ya está en m/s²
    END,
    vertical_accel = CASE 
      WHEN ABS((details->>'az')::FLOAT) > 10 THEN (details->>'az')::FLOAT / 100.0  -- Convertir mg a m/s²
      ELSE (details->>'az')::FLOAT  -- Ya está en m/s²
    END,
    angular_velocity = CASE
      WHEN details ? 'gx' AND details ? 'gy' AND details ? 'gz' THEN
        SQRT(
          POWER((details->>'gx')::FLOAT, 2) + 
          POWER((details->>'gy')::FLOAT, 2) + 
          POWER((details->>'gz')::FLOAT, 2)
        )
      ELSE NULL
    END
  WHERE 
    details IS NOT NULL 
    AND details ? 'ax'
    AND turn_direction IS NULL;

  GET DIAGNOSTICS eventos_actualizados = ROW_COUNT;
  
  RAISE NOTICE 'Backfill completado: % eventos actualizados con dirección', eventos_actualizados;
END $$;

-- ========================================================================
-- VERIFICACIÓN
-- ========================================================================

-- Mostrar distribución de direcciones
DO $$
DECLARE
  total_eventos INTEGER;
  con_direccion INTEGER;
  derecha INTEGER;
  izquierda INTEGER;
  frontal INTEGER;
  recto INTEGER;
BEGIN
  SELECT COUNT(*) INTO total_eventos FROM stability_events;
  SELECT COUNT(*) INTO con_direccion FROM stability_events WHERE turn_direction IS NOT NULL;
  SELECT COUNT(*) INTO derecha FROM stability_events WHERE turn_direction = 'derecha';
  SELECT COUNT(*) INTO izquierda FROM stability_events WHERE turn_direction = 'izquierda';
  SELECT COUNT(*) INTO frontal FROM stability_events WHERE turn_direction = 'frontal';
  SELECT COUNT(*) INTO recto FROM stability_events WHERE turn_direction = 'recto';
  
  RAISE NOTICE '========================================';
  RAISE NOTICE 'RESUMEN MIGRACIÓN 009';
  RAISE NOTICE '========================================';
  RAISE NOTICE 'Total eventos: %', total_eventos;
  RAISE NOTICE 'Con dirección: % (%.1f%%)', con_direccion, (con_direccion::FLOAT / NULLIF(total_eventos, 0) * 100);
  RAISE NOTICE '  - Derecha: %', derecha;
  RAISE NOTICE '  - Izquierda: %', izquierda;
  RAISE NOTICE '  - Frontal: %', frontal;
  RAISE NOTICE '  - Recto: %', recto;
  RAISE NOTICE '========================================';
END $$;
