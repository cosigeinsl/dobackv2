/**
 * FASE 0: SI Validator (SIN si_normalized)
 * 
 * REGLA ÚNICA:
 * 1. si_raw: Valor original del firmware (tal cual del CSV)
 * 2. si_clamped: clamp(si_raw, 0, 1)
 * 3. Clasificación SIEMPRE con si_clamped
 * 4. NO EXISTE si_normalized (eliminado para evitar confusión)
 * 
 * DECISIÓN TÉCNICA:
 * - NO llamar a normalizeSI() legacy
 * - Regla porcentaje: si_raw > 1.5 SIN CAP (maneja 150, 200, etc.)
 */

export interface SIValidationResult {
    si_raw: number;        // Valor original del firmware
    si_clamped: number;    // clamp(si_raw, 0, 1) - USADO PARA CLASIFICAR
    is_valid: boolean;
    warnings: string[];
}

/**
 * Valida y normaliza SI del firmware
 * 
 * Casos manejados:
 * - SI negativo (giro extremo) → clampea a 0
 * - SI = 0 (inclinación crítica) → válido
 * - SI > 1.5 (porcentaje mal convertido) → divide por 100
 * - SI > 1 (tras conversión) → clampea a 1
 * 
 * @param rawSi - Valor SI del firmware (puede ser unknown)
 * @returns SIValidationResult con si_raw, si_clamped, warnings
 * 
 * @example
 * ```typescript
 * const validation = validateAndNormalizeSI(85);
 * // { si_raw: 85, si_clamped: 0.85, is_valid: true, warnings: ['SI convertido desde porcentaje'] }
 * 
 * const severity = classifySeverityFromSI(validation.si_clamped);
 * ```
 */
export function validateAndNormalizeSI(rawSi: unknown): SIValidationResult {
    const si_raw_original = Number(rawSi);
    let si_processed = si_raw_original;
    const warnings: string[] = [];
    
    // 1. Validar que es número finito
    if (!Number.isFinite(si_raw_original)) {
        return {
            si_raw: typeof rawSi === 'number' ? rawSi : -999,
            si_clamped: 0,
            is_valid: false,
            warnings: ['SI no es numero valido']
        };
    }
    
    // 2. REGLA PORCENTAJE: Si SI > 1.5 → asumir porcentaje (SIN CAP 120)
    // Maneja casos: 85, 150, 200, etc.
    if (si_processed > 1.5) {
        si_processed = si_processed / 100;
        warnings.push(`SI convertido desde porcentaje: ${si_raw_original} → ${si_processed.toFixed(3)}`);
        
        // Si tras dividir SIGUE > 1.5, warning fuerte (dato anómalo)
        if (si_processed > 1.5) {
            warnings.push(`⚠️ SI tras conversión sigue > 1.5 (${si_processed}). Revisar dato.`);
        }
    }
    
    // 3. Caso especial: SI negativo (giro extremadamente rápido)
    if (si_processed < 0) {
        warnings.push(`SI negativo (${si_processed.toFixed(3)}). Giro extremo. Clampeado a 0.`);
        return {
            si_raw: si_raw_original,
            si_clamped: 0,
            is_valid: true,
            warnings
        };
    }
    
    // 4. Caso especial: SI = 0 (inclinación crítica exacta)
    if (si_processed === 0) {
        warnings.push('SI = 0. Inclinacion critica.');
        return {
            si_raw: si_raw_original,
            si_clamped: 0,
            is_valid: true,
            warnings
        };
    }
    
    // 5. CLAMP [0, 1] - SIMPLE Y DIRECTO
    const si_clamped = Math.min(Math.max(si_processed, 0), 1);
    
    if (si_processed > 1) {
        warnings.push(`SI > 1 (${si_processed.toFixed(3)}). Clampeado a 1.`);
    }
    
    return {
        si_raw: si_raw_original,
        si_clamped,
        is_valid: true,
        warnings
    };
}

/**
 * Guarda SI en BD de forma compatible
 * 
 * @param validation - Resultado de validateAndNormalizeSI
 * @returns Objeto para campo details de stability_events
 */
export function formatSIForStorage(validation: SIValidationResult) {
    return {
        si: validation.si_clamped,      // Para compatibilidad (clasificación usa esto)
        si_raw: validation.si_raw,      // Para análisis/debugging
        si_warnings: validation.warnings.length > 0 ? validation.warnings : undefined
    };
}
