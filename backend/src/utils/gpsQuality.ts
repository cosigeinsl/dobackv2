/**
 * Calidad GPS basada en HDOP y NumSats.
 * fix siempre NULL en BD → ignorado por completo.
 * BAD ultra-estricto: solo evidencia dura (hdop>=10, sats<4).
 * Ausencia de datos → OK (nunca BAD por falta de evidencia).
 */

export type GpsQualityLevel = 'GOOD' | 'OK' | 'BAD';

/**
 * Calcula gpsQuality de forma determinista y auditable.
 * fix no se usa (en nuestra BD siempre NULL).
 * BAD solo con evidencia dura: satellites<4 o hdop>=10.
 */
export function computeGpsQuality(
    hdop: number | null | undefined,
    numSats: number | null | undefined,
    _fix?: string | number | null | undefined
): GpsQualityLevel {
    const hasHdop = hdop != null && Number.isFinite(hdop);
    const hasSats = numSats != null && Number.isFinite(numSats);

    // Evidencia dura → BAD
    if (hasSats && numSats! < 4) return 'BAD';
    if (hasHdop && hdop! >= 10) return 'BAD';

    // Si hay hdop
    if (hasHdop) {
        if (hdop! <= 3) return 'GOOD';
        if (hdop! < 10) return 'OK';
    }

    // Si no hay hdop pero hay sats
    if (hasSats) {
        if (numSats! >= 6) return 'GOOD';
        if (numSats! >= 4) return 'OK';
    }

    // Faltan ambos → OK (nunca BAD por ausencia)
    return 'OK';
}
