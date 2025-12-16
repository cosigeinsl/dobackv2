/**
 * Normaliza severidades a los valores oficiales (GRAVE, MODERADA, LEVE)
 * Admite abreviaturas (G/M/L), acentos y variantes como CRITICA/CRÍTICA.
 */
export type NormalizedSeverity = 'GRAVE' | 'MODERADA' | 'LEVE';

export function normalizeSeverityUpper(severity?: string | null): NormalizedSeverity {
    if (!severity) return 'LEVE';

    const normalized = severity
        .toString()
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase();

    if (normalized === 'g' || normalized.startsWith('grav') || normalized.startsWith('crit')) {
        return 'GRAVE';
    }
    if (normalized === 'm' || normalized.startsWith('mod')) {
        return 'MODERADA';
    }
    return 'LEVE';
}

export function normalizeSeverityLower(severity?: string | null): 'grave' | 'moderada' | 'leve' {
    return normalizeSeverityUpper(severity).toLowerCase() as 'grave' | 'moderada' | 'leve';
}

