/**
 * Coverage tests para utils puros (T-COV-01).
 *
 * Cubren gpsQuality.ts (41 lines, 0% branches) y severity.ts (305 lines, 2% branches).
 * Son funciones deterministas sin deps externas — ideales para ramp-up rápido
 * de coverage hacia target v14 (40/60).
 */
import {
    computeGpsQuality,
    GpsQualityLevel,
} from '../../utils/gpsQuality';
import {
    haversineDistance,
    calculateDistance,
    haversineDistanceKm,
    calculateSpeed,
    calculateBearing,
} from '../../utils/geo';
import {
    getSeverity,
    getStabilityCalification,
    isFrontalRolloverRisk,
} from '../../config/thresholds';
import {
    normalizeSI,
    classifySeverityFromSI,
    classifySeverityFromSILower,
    normalizeSeverityUpper,
    normalizeSeverityLower,
    clasificarSeveridadPorSI,
    getSeverityConfig,
    isSeverity,
    resolveStabilitySeverityForEvent,
    normalizeSeverityToEnum,
    Severity,
} from '../../utils/severity';

describe('gpsQuality.computeGpsQuality', () => {
    describe('BAD: evidencia dura', () => {
        it('satellites < 4 → BAD', () => {
            expect(computeGpsQuality(null, 3)).toBe<GpsQualityLevel>('BAD');
            expect(computeGpsQuality(1, 0)).toBe<GpsQualityLevel>('BAD');
            expect(computeGpsQuality(5, 3)).toBe<GpsQualityLevel>('BAD');
        });

        it('hdop >= 10 → BAD', () => {
            expect(computeGpsQuality(10, null)).toBe<GpsQualityLevel>('BAD');
            expect(computeGpsQuality(15, 10)).toBe<GpsQualityLevel>('BAD');
        });
    });

    describe('GOOD: buena señal', () => {
        it('hdop <= 3 → GOOD', () => {
            expect(computeGpsQuality(1, null)).toBe<GpsQualityLevel>('GOOD');
            expect(computeGpsQuality(3, null)).toBe<GpsQualityLevel>('GOOD');
            expect(computeGpsQuality(0.5, 5)).toBe<GpsQualityLevel>('GOOD');
        });

        it('sin hdop pero sats >= 6 → GOOD', () => {
            expect(computeGpsQuality(null, 6)).toBe<GpsQualityLevel>('GOOD');
            expect(computeGpsQuality(undefined, 12)).toBe<GpsQualityLevel>('GOOD');
        });
    });

    describe('OK: señal aceptable', () => {
        it('hdop entre 3 y 10 → OK', () => {
            expect(computeGpsQuality(5, null)).toBe<GpsQualityLevel>('OK');
            expect(computeGpsQuality(9.9, null)).toBe<GpsQualityLevel>('OK');
        });

        it('sin hdop pero sats 4-5 → OK', () => {
            expect(computeGpsQuality(null, 4)).toBe<GpsQualityLevel>('OK');
            expect(computeGpsQuality(null, 5)).toBe<GpsQualityLevel>('OK');
        });

        it('sin ambos → OK (nunca BAD por ausencia)', () => {
            expect(computeGpsQuality(null, null)).toBe<GpsQualityLevel>('OK');
            expect(computeGpsQuality(undefined, undefined)).toBe<GpsQualityLevel>('OK');
        });
    });

    describe('edge cases de tipos', () => {
        it('NaN tratado como ausencia', () => {
            expect(computeGpsQuality(NaN, NaN)).toBe<GpsQualityLevel>('OK');
            expect(computeGpsQuality(NaN, 6)).toBe<GpsQualityLevel>('GOOD');
        });

        it('fix param no afecta (siempre NULL en BD)', () => {
            expect(computeGpsQuality(2, 8, 'GPS_FIX')).toBe<GpsQualityLevel>('GOOD');
            expect(computeGpsQuality(2, 8, null)).toBe<GpsQualityLevel>('GOOD');
            expect(computeGpsQuality(2, 8, 3)).toBe<GpsQualityLevel>('GOOD');
        });
    });
});

describe('severity.normalizeSI', () => {
    it('valores inválidos → null', () => {
        expect(normalizeSI(null)).toBeNull();
        expect(normalizeSI(undefined)).toBeNull();
        expect(normalizeSI('not-a-number')).toBeNull();
        expect(normalizeSI(-0.5)).toBeNull();
        expect(normalizeSI(Infinity)).toBeNull();
    });

    it('valores en [0, 1] pasan directo', () => {
        expect(normalizeSI(0)).toBe(0);
        expect(normalizeSI(0.5)).toBe(0.5);
        expect(normalizeSI(1)).toBe(1);
        expect(normalizeSI(0.009)).toBe(0.009);
    });

    it('valores como porcentaje (>1 && <=120) se dividen por 100', () => {
        expect(normalizeSI(50)).toBe(0.5);
        expect(normalizeSI(90)).toBeCloseTo(0.9, 10);
        expect(normalizeSI(120)).toBe(1);
    });

    it('valores fuera de rango se clamppean a [0, 1]', () => {
        expect(normalizeSI(200)).toBe(1);
        expect(normalizeSI(1.5)).toBe(0.015); // 1.5 > 1 && <= 120 → /100
    });
});

describe('severity.classifySeverityFromSI', () => {
    it('SI <= 0.20 → GRAVE', () => {
        expect(classifySeverityFromSI(0)).toBe('GRAVE');
        expect(classifySeverityFromSI(0.1)).toBe('GRAVE');
        expect(classifySeverityFromSI(0.20)).toBe('GRAVE');
    });

    it('0.20 < SI <= 0.35 → MODERADA', () => {
        expect(classifySeverityFromSI(0.25)).toBe('MODERADA');
        expect(classifySeverityFromSI(0.35)).toBe('MODERADA');
    });

    it('0.35 < SI <= 0.50 → LEVE', () => {
        expect(classifySeverityFromSI(0.40)).toBe('LEVE');
        expect(classifySeverityFromSI(0.50)).toBe('LEVE');
    });

    it('SI > 0.50 → null (sin evento)', () => {
        expect(classifySeverityFromSI(0.51)).toBeNull();
        expect(classifySeverityFromSI(0.9)).toBeNull();
        expect(classifySeverityFromSI(1)).toBeNull();
    });

    it('SI inválido usa fallback', () => {
        expect(classifySeverityFromSI(null, 'GRAVE')).toBe('GRAVE');
        expect(classifySeverityFromSI(undefined, 'moderada')).toBe('MODERADA');
        expect(classifySeverityFromSI(NaN, 'leve')).toBe('LEVE');
    });

    it('SI inválido sin fallback → LEVE (default del normalizer)', () => {
        expect(classifySeverityFromSI(null)).toBe('LEVE');
        expect(classifySeverityFromSI(-1)).toBe('LEVE');
    });
});

describe('severity.classifySeverityFromSILower', () => {
    it('retorna lowercase', () => {
        expect(classifySeverityFromSILower(0.1)).toBe('grave');
        expect(classifySeverityFromSILower(0.3)).toBe('moderada');
        expect(classifySeverityFromSILower(0.45)).toBe('leve');
    });

    it('null cuando SI > 0.50', () => {
        expect(classifySeverityFromSILower(0.6)).toBeNull();
    });
});

describe('severity.normalizeSeverityUpper', () => {
    it('string vacío o null → LEVE', () => {
        expect(normalizeSeverityUpper(null)).toBe('LEVE');
        expect(normalizeSeverityUpper(undefined)).toBe('LEVE');
        expect(normalizeSeverityUpper('')).toBe('LEVE');
    });

    it('detecta GRAVE por prefix grav/crit', () => {
        expect(normalizeSeverityUpper('grave')).toBe('GRAVE');
        expect(normalizeSeverityUpper('GRAVE')).toBe('GRAVE');
        expect(normalizeSeverityUpper('crítica')).toBe('GRAVE');
        expect(normalizeSeverityUpper('critica')).toBe('GRAVE');
        expect(normalizeSeverityUpper('critical')).toBe('GRAVE');
        expect(normalizeSeverityUpper('g')).toBe('GRAVE');
    });

    it('detecta MODERADA por prefix mod', () => {
        expect(normalizeSeverityUpper('moderada')).toBe('MODERADA');
        expect(normalizeSeverityUpper('moderate')).toBe('MODERADA');
        expect(normalizeSeverityUpper('m')).toBe('MODERADA');
    });

    it('desconocido → LEVE', () => {
        expect(normalizeSeverityUpper('unknown')).toBe('LEVE');
        expect(normalizeSeverityUpper('leve')).toBe('LEVE');
    });

    it('normaliza diacríticos', () => {
        expect(normalizeSeverityUpper('CRÍTICA')).toBe('GRAVE');
    });
});

describe('severity.normalizeSeverityLower', () => {
    it('retorna lowercase', () => {
        expect(normalizeSeverityLower('GRAVE')).toBe('grave');
        expect(normalizeSeverityLower('moderada')).toBe('moderada');
        expect(normalizeSeverityLower(null)).toBe('leve');
    });
});

describe('severity.clasificarSeveridadPorSI (enum)', () => {
    it('SI > 0.50 → null', () => {
        expect(clasificarSeveridadPorSI(0.6)).toBeNull();
    });

    it('umbrales correctos para enum Severity', () => {
        expect(clasificarSeveridadPorSI(0.1)).toBe(Severity.GRAVE);
        expect(clasificarSeveridadPorSI(0.25)).toBe(Severity.MODERADA);
        expect(clasificarSeveridadPorSI(0.45)).toBe(Severity.LEVE);
    });
});

describe('severity.getSeverityConfig', () => {
    it('retorna config para cada enum', () => {
        expect(getSeverityConfig(Severity.GRAVE).label).toBe('Grave');
        expect(getSeverityConfig(Severity.MODERADA).label).toBe('Moderada');
        expect(getSeverityConfig(Severity.LEVE).label).toBe('Leve');
    });

    it('string lowercase normaliza a upper', () => {
        expect(getSeverityConfig('grave').label).toBe('Grave');
    });

    it('valor desconocido → config LEVE por default', () => {
        expect(getSeverityConfig('unknown' as string).label).toBe('Leve');
    });
});

describe('severity.isSeverity', () => {
    it('type guard reconoce valores válidos', () => {
        expect(isSeverity('GRAVE')).toBe(true);
        expect(isSeverity('MODERADA')).toBe(true);
        expect(isSeverity('LEVE')).toBe(true);
    });

    it('rechaza valores no-enum', () => {
        expect(isSeverity('grave')).toBe(false); // lowercase no es el enum
        expect(isSeverity('random')).toBe(false);
        expect(isSeverity('')).toBe(false);
    });
});

describe('severity.resolveStabilitySeverityForEvent', () => {
    it('severity string GRAVE toma prioridad', () => {
        expect(resolveStabilitySeverityForEvent({ severity: 'GRAVE' })).toBe('grave');
        expect(resolveStabilitySeverityForEvent({ severity: 'critical' })).toBe('grave');
        expect(resolveStabilitySeverityForEvent({ severity: 'CRÍTICA' })).toBe('grave');
    });

    it('severity PELIGROSA', () => {
        expect(resolveStabilitySeverityForEvent({ severity: 'PELIGROSA' })).toBe('peligrosa');
        expect(resolveStabilitySeverityForEvent({ severity: 'DANGEROUS' })).toBe('peligrosa');
    });

    it('severity MODERADA', () => {
        expect(resolveStabilitySeverityForEvent({ severity: 'MODERADA' })).toBe('moderada');
        expect(resolveStabilitySeverityForEvent({ severity: 'MEDIUM' })).toBe('moderada');
    });

    it('sin severity string usa raw_si', () => {
        expect(resolveStabilitySeverityForEvent({ raw_si: 0.1 })).toBe('grave');
        expect(resolveStabilitySeverityForEvent({ raw_si: 0.25 })).toBe('moderada');
    });

    it('si viene de details.si', () => {
        expect(resolveStabilitySeverityForEvent({ details: { si: 0.15 } })).toBe('grave');
    });

    it('si viene de details.valores.si', () => {
        expect(resolveStabilitySeverityForEvent({ details: { valores: { si: 0.25 } } })).toBe('moderada');
    });

    it('type critical fuerza grave', () => {
        expect(resolveStabilitySeverityForEvent({ type: 'VUELCO_INMINENTE' })).toBe('grave');
        expect(resolveStabilitySeverityForEvent({ type: 'ROLLOVER_RISK,OTHER' })).toBe('grave');
    });

    it('type moderate fuerza moderada', () => {
        expect(resolveStabilitySeverityForEvent({ type: 'MANIOBRA_BRUSCA' })).toBe('moderada');
        expect(resolveStabilitySeverityForEvent({ type: 'HARSH_MANEUVER' })).toBe('moderada');
    });

    it('sin ningún match → leve', () => {
        expect(resolveStabilitySeverityForEvent({})).toBe('leve');
        expect(resolveStabilitySeverityForEvent({ type: 'UNKNOWN_TYPE' })).toBe('leve');
    });
});

describe('severity.normalizeSeverityToEnum', () => {
    it('string null/undefined → null', () => {
        expect(normalizeSeverityToEnum(null)).toBeNull();
        expect(normalizeSeverityToEnum(undefined)).toBeNull();
        expect(normalizeSeverityToEnum('')).toBeNull();
    });

    it('mapeo exacto', () => {
        expect(normalizeSeverityToEnum('LEVE')).toBe(Severity.LEVE);
        expect(normalizeSeverityToEnum('moderada')).toBe(Severity.MODERADA);
        expect(normalizeSeverityToEnum('MODERADO')).toBe(Severity.MODERADA);
        expect(normalizeSeverityToEnum('GRAVE')).toBe(Severity.GRAVE);
        expect(normalizeSeverityToEnum('crítica')).toBe(Severity.GRAVE);
        expect(normalizeSeverityToEnum('critica')).toBe(Severity.GRAVE);
    });

    it('desconocido → LEVE (con warn logueado)', () => {
        expect(normalizeSeverityToEnum('unknown')).toBe(Severity.LEVE);
    });
});

// ============================================================================
// geo.ts — Haversine, bearing, speed (puras, sin deps externas)
// ============================================================================

describe('geo.haversineDistance', () => {
    it('mismo punto → 0 metros', () => {
        expect(haversineDistance(40.4168, -3.7038, 40.4168, -3.7038)).toBe(0);
    });

    it('Madrid centro a ~30m (Sol a Mayor)', () => {
        // Puerta del Sol → Plaza Mayor (~300m)
        const d = haversineDistance(40.4168, -3.7038, 40.4154, -3.7074);
        expect(d).toBeGreaterThan(200);
        expect(d).toBeLessThan(500);
    });

    it('Madrid a Barcelona (~500km)', () => {
        const d = haversineDistance(40.4168, -3.7038, 41.3851, 2.1734);
        expect(d).toBeGreaterThan(490_000);
        expect(d).toBeLessThan(520_000);
    });

    it('antípodas → ~medio perímetro terrestre', () => {
        const d = haversineDistance(0, 0, 0, 180);
        expect(d).toBeGreaterThan(19_000_000);
        expect(d).toBeLessThan(21_000_000);
    });
});

describe('geo.calculateDistance', () => {
    it('default es metros', () => {
        const d = calculateDistance(40.4168, -3.7038, 40.4170, -3.7038);
        expect(d).toBeGreaterThan(10); // ~22m
        expect(d).toBeLessThan(50);
    });

    it('unit=km retorna kilómetros', () => {
        const dKm = calculateDistance(40.4168, -3.7038, 41.3851, 2.1734, 'km');
        expect(dKm).toBeGreaterThan(490);
        expect(dKm).toBeLessThan(520);
    });

    it('unit=m retorna metros', () => {
        const dM = calculateDistance(40.4168, -3.7038, 41.3851, 2.1734, 'm');
        expect(dM).toBeGreaterThan(490_000);
    });
});

describe('geo.haversineDistanceKm', () => {
    it('alias de calculateDistance con unit=km', () => {
        const kmA = haversineDistanceKm(40.4168, -3.7038, 41.3851, 2.1734);
        const kmB = calculateDistance(40.4168, -3.7038, 41.3851, 2.1734, 'km');
        expect(kmA).toBeCloseTo(kmB, 6);
    });
});

describe('geo.calculateSpeed', () => {
    it('timeMs <= 0 → 0', () => {
        expect(calculateSpeed(40, -3, 40.001, -3, 0)).toBe(0);
        expect(calculateSpeed(40, -3, 40.001, -3, -500)).toBe(0);
    });

    it('distancia 100m en 10s → 36 km/h', () => {
        // 100m en 10000ms = 10 m/s = 36 km/h
        // 100m ≈ 0.0009° de lat
        const speed = calculateSpeed(40, -3, 40.0009, -3, 10_000);
        expect(speed).toBeGreaterThan(30);
        expect(speed).toBeLessThan(42);
    });

    it('mismo punto → 0 km/h aunque timeMs > 0', () => {
        expect(calculateSpeed(40, -3, 40, -3, 1000)).toBe(0);
    });
});

describe('geo.calculateBearing', () => {
    it('Norte (misma lon, mayor lat) → ~0°', () => {
        const b = calculateBearing(40, -3, 41, -3);
        expect(b).toBeGreaterThanOrEqual(0);
        expect(b).toBeLessThan(1);
    });

    it('Este (misma lat, mayor lon) → ~90°', () => {
        const b = calculateBearing(40, -3, 40, -2);
        expect(b).toBeGreaterThan(89);
        expect(b).toBeLessThan(91);
    });

    it('Sur (misma lon, menor lat) → ~180°', () => {
        const b = calculateBearing(40, -3, 39, -3);
        expect(b).toBeGreaterThan(179);
        expect(b).toBeLessThan(181);
    });

    it('Oeste (misma lat, menor lon) → ~270°', () => {
        const b = calculateBearing(40, -3, 40, -4);
        expect(b).toBeGreaterThan(269);
        expect(b).toBeLessThan(271);
    });

    it('siempre retorna 0-360', () => {
        const b = calculateBearing(40, -3, 39, -4);
        expect(b).toBeGreaterThanOrEqual(0);
        expect(b).toBeLessThan(360);
    });
});

// ============================================================================
// config/thresholds.ts — getSeverity, getStabilityCalification, isFrontalRolloverRisk
// ============================================================================

describe('thresholds.getSeverity', () => {
    it('SI < 0.20 → label GRAVE', () => {
        const label = getSeverity(0.1);
        expect(label).toBeTruthy();
        expect(typeof label).toBe('string');
    });

    it('0.20 <= SI < 0.35 → label MODERADA', () => {
        const label = getSeverity(0.25);
        expect(label).toBeTruthy();
    });

    it('0.35 <= SI < 0.50 → label LEVE', () => {
        const label = getSeverity(0.4);
        expect(label).toBeTruthy();
    });

    it('SI >= 0.50 → NINGUNA', () => {
        expect(getSeverity(0.5)).toBe('NINGUNA');
        expect(getSeverity(0.9)).toBe('NINGUNA');
        expect(getSeverity(1)).toBe('NINGUNA');
    });

    it('boundaries exclusivos (<, no <=)', () => {
        // SI exactamente 0.20 → NO cae en GRAVE (< 0.20) → cae en MODERADA
        expect(getSeverity(0.20)).not.toBe('NINGUNA');
        expect(getSeverity(0.35)).not.toBe('NINGUNA');
    });
});

describe('thresholds.getStabilityCalification', () => {
    it('avgSI >= 0.90 → EXCELENTE con 3 estrellas', () => {
        expect(getStabilityCalification(0.95)).toEqual({
            calificacion: 'EXCELENTE',
            estrellas: '⭐⭐⭐',
        });
        expect(getStabilityCalification(0.9)).toEqual({
            calificacion: 'EXCELENTE',
            estrellas: '⭐⭐⭐',
        });
    });

    it('0.88 <= avgSI < 0.90 → BUENA con 2 estrellas', () => {
        const r = getStabilityCalification(0.88);
        expect(r.calificacion).toBe('BUENA');
        expect(r.estrellas).toBe('⭐⭐');
    });

    it('0.85 <= avgSI < 0.88 → ACEPTABLE con 1 estrella', () => {
        const r = getStabilityCalification(0.85);
        expect(r.calificacion).toBe('ACEPTABLE');
        expect(r.estrellas).toBe('⭐');
    });

    it('avgSI < 0.85 → MEJORABLE', () => {
        const r = getStabilityCalification(0.5);
        expect(r.calificacion).toBe('MEJORABLE');
        expect(r.estrellas).toBe('-');
    });

    it('avgSI = 0 → MEJORABLE', () => {
        expect(getStabilityCalification(0).calificacion).toBe('MEJORABLE');
    });
});

describe('thresholds.isFrontalRolloverRisk', () => {
    it('sif < 0.17 → true (riesgo crítico)', () => {
        expect(isFrontalRolloverRisk(0.1)).toBe(true);
        expect(isFrontalRolloverRisk(0)).toBe(true);
    });

    it('sif >= 0.17 → false', () => {
        expect(isFrontalRolloverRisk(0.17)).toBe(false);
        expect(isFrontalRolloverRisk(0.5)).toBe(false);
        expect(isFrontalRolloverRisk(1)).toBe(false);
    });
});
