/**
 * 🎯 StabilometreDomain - Lógica pura para calcular estado del Stabilometre
 * 
 * Implementa las reglas DOBACK V2 para simular el dispositivo físico:
 * - 10 LEDs acumulativos (más LEDs = peor, nivel de alarma)
 * - Alarma acústica según tabla (NONE, 1Hz, 4Hz, CONTINUOUS)
 * - Estado NO DATA cuando no hay SI disponible
 * 
 * @version 1.0
 * @date 2025-12-15
 */

export type BeepMode = 'NONE' | '1Hz' | '4Hz' | 'CONTINUOUS';
export type StabilometreZone = 'SAFE' | 'WARNING' | 'DANGER' | 'CRITICAL';

export interface StabilometreState {
    ledsOn: boolean[];  // Array de 10 booleans (acumulativo: si LED5 está on, 1-5 están on)
    beepMode: BeepMode;
    flashEligible: boolean;  // true si remaining < 5% (visible para todos)
    zone: StabilometreZone;
    remainingStabilityPercent: number | null;
    hasData: boolean;  // false si no hay SI disponible
    errorMessage?: string;  // Mensaje de error si hay inconsistencia (ej. "series mismatch")
}

/**
 * Calcula el estado del Stabilometre a partir del Remaining Stability %
 * 
 * ⚠️ CRÍTICO: LEDs son ACUMULATIVOS (barra de riesgo/alarma), no solo uno activo
 * ⚠️ SEMÁNTICA CORREGIDA: Más LEDs encendidos = PEOR (nivel de alarma)
 * 
 * Reglas DOBACK V2 (corregidas):
 * El dispositivo es un "warning device": cuando la estabilidad BAJA hasta un umbral,
 * se activa ese nivel de alarma (más LEDs = más riesgo).
 * 
 * - remaining ≤ 10% → LEDs 1-10 encendidos + beep CONTINUOUS (CRÍTICO)
 * - remaining ≤ 20% → LEDs 1-9 encendidos + beep CONTINUOUS (PELIGRO)
 * - remaining ≤ 30% → LEDs 1-8 encendidos + beep 4Hz (ALERTA ALTA)
 * - remaining ≤ 35% → LEDs 1-7 encendidos + beep 1Hz (ALERTA)
 * - remaining ≤ 40% → LEDs 1-6 encendidos + beep 1Hz (ADVERTENCIA)
 * - remaining ≤ 50% → LEDs 1-5 encendidos + beep NONE (ATENCIÓN)
 * - remaining ≤ 55% → LEDs 1-4 encendidos + beep NONE (SEGURO)
 * - remaining ≤ 65% → LEDs 1-3 encendidos + beep NONE (SEGURO)
 * - remaining ≤ 70% → LEDs 1-2 encendidos + beep NONE (SEGURO)
 * - remaining ≤ 75% → LED1 encendido + beep NONE (SEGURO)
 * - remaining > 75% → 0 LEDs + beep NONE (ESTABILIDAD PERFECTA)
 * - remaining < 5% → LEDs 1-10 PARPADEAN + beep CONTINUOUS (visible para todos)
 * 
 * Semántica:
 * - SI (0..1) = remaining stability fraction (1=perfecta, 0=crítica)
 * - RemainingStability% = round(SI * 100)
 * - Más LEDs encendidos = menor estabilidad = mayor riesgo = más alarma
 * 
 * @param remainingStabilityPercent - Porcentaje de estabilidad restante (0-100) o null si no hay datos
 * @returns Estado completo del Stabilometre
 */
export function calculateStabilometreState(
    remainingStabilityPercent: number | null
): StabilometreState {
    // 1. PRIMERO: Evaluar hasData
    if (remainingStabilityPercent === null) {
        return {
            ledsOn: Array(10).fill(false),
            beepMode: 'NONE',
            flashEligible: false,
            zone: 'SAFE',
            remainingStabilityPercent: null,
            hasData: false
        };
    }

    // 2. SEGUNDO: Clamp y redondeo
    // Política de límites: clamp si fuera de [0..100]
    const clamped = Math.max(0, Math.min(100, remainingStabilityPercent));
    const remaining = Math.round(clamped);

    // 3. TERCERO: Calcular beep/ledLevel con thresholds (orden descendente)
    // Evaluar de mayor a menor para que el primer threshold que se cumpla sea el correcto
    let ledsOn: boolean[] = Array(10).fill(false);
    let beepMode: BeepMode = 'NONE';
    let zone: StabilometreZone = 'SAFE';

    if (remaining <= 10) {
        // LEDs 1-10 encendidos
        ledsOn = Array(10).fill(true);
        beepMode = 'CONTINUOUS';
        zone = 'CRITICAL';
    } else if (remaining <= 20) {
        // LEDs 1-9 encendidos
        ledsOn = Array(9).fill(true).concat([false]);
        beepMode = 'CONTINUOUS';
        zone = 'CRITICAL';
    } else if (remaining <= 30) {
        // LEDs 1-8 encendidos
        ledsOn = Array(8).fill(true).concat([false, false]);
        beepMode = '4Hz';
        zone = 'DANGER';
    } else if (remaining <= 35) {
        // LEDs 1-7 encendidos
        ledsOn = Array(7).fill(true).concat([false, false, false]);
        beepMode = '1Hz';
        zone = 'WARNING';
    } else if (remaining <= 40) {
        // LEDs 1-6 encendidos
        ledsOn = Array(6).fill(true).concat([false, false, false, false]);
        beepMode = '1Hz';
        zone = 'WARNING';
    } else if (remaining <= 50) {
        // LEDs 1-5 encendidos
        ledsOn = Array(5).fill(true).concat([false, false, false, false, false]);
        beepMode = 'NONE';
        zone = 'WARNING';
    } else if (remaining <= 55) {
        // LEDs 1-4 encendidos
        ledsOn = Array(4).fill(true).concat([false, false, false, false, false, false]);
        beepMode = 'NONE';
        zone = 'SAFE';
    } else if (remaining <= 65) {
        // LEDs 1-3 encendidos
        ledsOn = Array(3).fill(true).concat([false, false, false, false, false, false, false]);
        beepMode = 'NONE';
        zone = 'SAFE';
    } else if (remaining <= 70) {
        // LEDs 1-2 encendidos
        ledsOn = Array(2).fill(true).concat([false, false, false, false, false, false, false, false]);
        beepMode = 'NONE';
        zone = 'SAFE';
    } else if (remaining <= 75) {
        // LED1 encendido
        ledsOn = [true].concat(Array(9).fill(false));
        beepMode = 'NONE';
        zone = 'SAFE';
    } else {
        // remaining > 75% → 0 LEDs (estado idle)
        ledsOn = Array(10).fill(false);
        beepMode = 'NONE';
        zone = 'SAFE';
    }

    // 4. CUARTO: Calcular flashEligible (independiente)
    // flashEligible = remaining < 5 (siempre, independiente de thresholds)
    const flashEligible = remaining < 5;

    return {
        ledsOn,
        beepMode,
        flashEligible,
        zone,
        remainingStabilityPercent: remaining,
        hasData: true
    };
}

