/**
 * Configuración central del detector de eventos de estabilidad.
 *
 * Taxonomía final (4 eventos operativos, en español):
 *   1. MANIOBRA_BRUSCA              (primario, prioridad Media)
 *   2. CARGA_LATERAL_ELEVADA        (primario, prioridad Media-Alta)
 *   3. INCLINACION_LATERAL_EXCESIVA (primario, prioridad Alta)
 *   4. RIESGO_COMPUESTO_DE_VUELCO   (compuesto, prioridad Muy Alta)
 *
 * Todo en este archivo es EXPLÍCITAMENTE PROVISIONAL salvo donde
 * `CALIBRATION_STATUS` diga `'validated'`. Cualquier cambio aquí debe
 * incrementar `CALIBRATION_VERSION` y documentar el motivo en el commit.
 *
 * ¿Por qué centralizar? Las reglas (`stabilityDetectionRules.ts`), las
 * utilidades forenses (`rolloverCause.ts`, `descriptiveEventClassification.ts`),
 * el detector legacy (`EventDetectorWithGPS.ts`) y el compound detector
 * deben leer desde un único lugar. Esto permite recalibrar sin tocar
 * reglas ni detectores.
 */

// ═══════════════════════════════════════════════════════════════════════════
// EJE DE GIRO DINÁMICO (yaw rate)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Campo físico del punto de estabilidad que reporta el yaw rate.
 * Validado experimentalmente (2026-04-23): es `gy`, no `gz`.
 *
 * Uso obligatorio en cualquier regla nueva: `pt[DYNAMIC_ROTATION_AXIS]`.
 * Código legacy que todavía lea `pt.gz` como yaw debe migrarse.
 */
export const DYNAMIC_ROTATION_AXIS = 'gy' as const;
export type DynamicRotationAxis = typeof DYNAMIC_ROTATION_AXIS;

// ═══════════════════════════════════════════════════════════════════════════
// ESTADO DE CALIBRACIÓN (por dimensión)
// ═══════════════════════════════════════════════════════════════════════════

export const CALIBRATION_STATUS = {
    /** Eje yaw: validado en campo. */
    DYNAMIC_ROTATION_AXIS: 'validated' as const,
    /** Escala de ay: m/s² confirmado vía auditoría del parser y unitsConfig.ts:10-14
     *  (Firmware mg → Parser mg/100 → BD m/s² → Detectores m/s²). */
    AY_SCALE: 'validated' as const,
    /** Umbrales por evento: primera versión, ajustar con datos reales. */
    EVENT_THRESHOLDS: 'provisional' as const,
    /** Regla del evento compuesto: v1 en shadow mode. */
    COMPOUND_RULE: 'provisional' as const,
};

export const CALIBRATION_VERSION = '2026-04-v1';

// ═══════════════════════════════════════════════════════════════════════════
// ESCALA DE ACELERACIÓN LATERAL (ay)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Escala en la que llega `ay` al detector desde BD.
 *
 * AUDITORÍA CERRADA (2026-04-24):
 *   - `unitsConfig.ts:10-14` declara: Firmware=mg → Parser=mg/100 → BD=m/s²
 *   - `imuAxesMapping.ts:74` confirma: ay.conversionFromFirmware = 'mg/100 = m/s²'
 *   - `EventDetectorWithGPS.ts:479` usa `ay < -3.0` (m/s²) consistente con lo anterior.
 *
 * Conclusión: en `stability_measurements.ay` el valor está en m/s², con rango
 * típico en ±39.2 m/s² (±4g). Umbrales en `EVENT_THRESHOLDS` DEBEN estar en m/s².
 *
 * Los umbrales del spec original (300/350/400) asumían escala raw mg; se
 * reescalaron dividiendo por 100 para pasar a m/s² — preservando la semántica
 * física del spec (aceleración lateral > ~0.3g).
 */
export const AY_SCALE_CURRENT: 'raw_mg' | 'ms2' = 'ms2';

// ═══════════════════════════════════════════════════════════════════════════
// UMBRALES POR EVENTO (taxonomía final)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Umbrales de disparo de los detectores primarios. Todos provisionales.
 * Unidades (verificadas 2026-04-24):
 *   - `yaw_rate_*`  → °/s (gy del CSV llega en °/s sin conversión, ver imuAxesMapping.ts:127-129)
 *   - `ay_*`        → m/s² (BD canónica, ver AY_SCALE_CURRENT)
 *   - `roll_*`      → grados
 *
 * Los umbrales de `ay` del spec original (300/350/400, 100) asumían raw mg;
 * aquí van en m/s² (equivalentes: 3.0/3.5/4.0, 1.0). Misma semántica física.
 */
export const EVENT_THRESHOLDS = {
    MANIOBRA_BRUSCA: {
        /** |gy| > este valor con inclinación baja ⇒ evento base. */
        yaw_rate_base: 15,
        /** |gy| ≥ este valor con inclinación baja ⇒ evento severo. */
        yaw_rate_severa: 25,
        /** Por encima de este roll, la maniobra se consideró consolidada (no aplica). */
        roll_max: 10,
    },
    CARGA_LATERAL_ELEVADA: {
        ay_base: 3.0,            // m/s² (≈ 0.3g) — spec raw_mg=300
        ay_estricta: 3.5,        // m/s² (≈ 0.36g) — spec raw_mg=350
        ay_conservadora: 4.0,    // m/s² (≈ 0.41g) — spec raw_mg=400
        roll_max: 20,
        yaw_rate_max: 10,
        /** Duración mínima sostenida (ms) para considerar el evento. */
        min_duration_ms: 300,
    },
    INCLINACION_LATERAL_EXCESIVA: {
        roll_base: 20,
        roll_critica: 30,
        /** Por encima de este ay, la dinámica es alta — no es postura estática. m/s² (spec raw_mg=100). */
        ay_max: 1.0,
        /** Por encima de este yaw rate, hay rotación — no es postura estática. */
        yaw_rate_max: 3,
    },
} as const;

export type EventThresholds = typeof EVENT_THRESHOLDS;

// ═══════════════════════════════════════════════════════════════════════════
// FILTRO ANTI-RUIDO
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Muestras consecutivas con alguna regla activa antes de emitir evento.
 * A 10 Hz, 5 muestras = 500 ms. Aumentar = menos falsos positivos, pero
 * se pierden eventos cortos (< 500 ms).
 */
export const MIN_SUSTAINED_SAMPLES = 5;

// ═══════════════════════════════════════════════════════════════════════════
// EVENTO COMPUESTO — RIESGO_COMPUESTO_DE_VUELCO
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Configuración del detector de síntesis (EVT-04).
 *
 * MODE:
 *   - `shadow`: calcula y loggea, NO persiste. Permite validar la regla
 *     contra datos reales sin impacto en producción ni en la UI.
 *   - `live`: persiste el evento en BD y se muestra en UI.
 *
 * WINDOW_SECONDS: ventana temporal alrededor de un primario para buscar
 * coocurrencias (antes/después).
 *
 * TRAZABILIDAD SHADOW:
 *   - Logger: `[compoundEventDetector] shadow-fire` (logger Winston).
 *   - Metadata: IDs de eventos primarios involucrados + ventana temporal
 *     + valores de SI/roll en la ventana.
 *   - Validación manual: `rg '\[compoundEventDetector\] shadow-fire' /path/a/logs`
 *     para cada sesión de prueba; comparar contra events reales.
 *
 * Transición shadow → live: una vez validado, cambiar `MODE` a `'live'` y
 * bumpear `CALIBRATION_VERSION`. Las emisiones en live empiezan desde ese
 * commit — no se re-emiten shadow events pasados.
 */
export const COMPOUND_DETECTION = {
    MODE: 'shadow' as 'shadow' | 'live',
    WINDOW_SECONDS: 3,
    /** Delta SI negativo sostenido en la ventana que cuenta como "SI empeorando". */
    SI_NEGATIVE_DELTA: 0.05,
    /** Muestras consecutivas de roll creciente para considerar tendencia. */
    ROLL_RISING_SAMPLES: 3,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// PRIORIDAD / SEVERIDAD POR TIPO (tabla explícita, no por sufijo)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Prioridad operativa de cada tipo emitido. La usa `StabilityEventService`
 * para derivar `severity` (GRAVE / MODERADA / LEVE) en el registro persistido.
 *
 * Mapeo prioridad → severity legacy:
 *   MEDIA        → MODERADA
 *   MEDIA_ALTA   → MODERADA
 *   ALTA         → GRAVE
 *   MUY_ALTA     → GRAVE
 */
export const EVENT_PRIORITY = {
    MANIOBRA_BRUSCA: 'MEDIA',
    MANIOBRA_BRUSCA_SEVERA: 'MEDIA_ALTA',
    CARGA_LATERAL_ELEVADA: 'MEDIA_ALTA',
    CARGA_LATERAL_ELEVADA_ESTRICTA: 'ALTA',
    INCLINACION_LATERAL_EXCESIVA: 'ALTA',
    INCLINACION_LATERAL_EXCESIVA_CRITICA: 'MUY_ALTA',
    RIESGO_COMPUESTO_DE_VUELCO: 'MUY_ALTA',
    ESTABILIDAD_BAJA: 'MEDIA',
} as const;

export type EventPriority = 'MEDIA' | 'MEDIA_ALTA' | 'ALTA' | 'MUY_ALTA';
export type CanonicalEventType = keyof typeof EVENT_PRIORITY;

/** Traduce prioridad a la severidad persistida hoy en `stability_events.severity`. */
export function priorityToLegacySeverity(priority: EventPriority): 'GRAVE' | 'MODERADA' | 'LEVE' {
    if (priority === 'ALTA' || priority === 'MUY_ALTA') return 'GRAVE';
    return 'MODERADA';
}
