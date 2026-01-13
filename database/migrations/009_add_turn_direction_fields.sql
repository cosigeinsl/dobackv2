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

DO $$
DECLARE
  eventos_actualizados INTEGER := 0;
BEGIN
  -- Actualizar dirección basándose en el campo ax de los detalles JSON (si existe)
  UPDATE stability_events e
  SET 
    turn_direction = CASE
      WHEN (details->>'ax')::FLOAT > 50 THEN 'derecha'
      WHEN (details->>'ax')::FLOAT < -50 THEN 'izquierda'
      WHEN ABS((details->>'ax')::FLOAT) < 50 AND ABS((details->>'ay')::FLOAT) > 200 THEN 'frontal'
      ELSE 'recto'
    END,
    lateral_accel = (details->>'ax')::FLOAT,
    longitudinal_accel = (details->>'ay')::FLOAT,
    vertical_accel = (details->>'az')::FLOAT,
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
