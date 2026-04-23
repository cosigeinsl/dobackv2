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
    /** Escala de ay (raw mg vs m/s²): pendiente auditoría del parser de ingesta. */
    AY_SCALE: 'provisional' as const,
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
 * Escala en la que llega `ay` desde la ingesta al detector.
 *
 * AUDITORÍA (2026-04-23): hay inconsistencia en el código legacy:
 *   - `EventDetectorWithGPS.ts:479` usa `ay < -3.0` (m/s²)
 *   - `stabilityDetectionRules.ts` (M4) usa `|ay| > 300` (raw ≈ mg)
 *
 * Los umbrales en `EVENT_THRESHOLDS` se interpretan en la escala elegida
 * aquí. Cambiar esta constante NO recalcula eventos históricos — solo afecta
 * las nuevas emisiones.
 *
 * TODO: auditar el parser (`RobustStabilityParser`, `sessionParsers`) para
 * confirmar en qué escala llega realmente `ay` a `stability_measurements`.
 * Hasta entonces, operamos en `'raw_mg'` (coincide con los umbrales del spec).
 */
export const AY_SCALE_CURRENT: 'raw_mg' | 'ms2' = 'raw_mg';

// ═══════════════════════════════════════════════════════════════════════════
// UMBRALES POR EVENTO (taxonomía final)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Umbrales de disparo de los detectores primarios. Todos provisionales.
 * Unidades:
 *   - `yaw_rate_*`  → deg/s (o la unidad nativa de `gy` — pendiente auditar)
 *   - `ay_*`        → escala definida por `AY_SCALE_CURRENT`
 *   - `roll_*`      → grados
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
        ay_base: 300,
        ay_estricta: 350,
        ay_conservadora: 400,
        roll_max: 20,
        yaw_rate_max: 10,
        /** Duración mínima sostenida (ms) para considerar el evento. */
        min_duration_ms: 300,
    },
    INCLINACION_LATERAL_EXCESIVA: {
        roll_base: 20,
        roll_critica: 30,
        /** Por encima de este ay, la dinámica es alta — no es postura estática. */
        ay_max: 100,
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
