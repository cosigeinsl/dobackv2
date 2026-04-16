import {
    isSpeedExceededForZone,
    speedExcessForZone,
    FUERA_FALLBACK_LIMIT_KMH,
} from '../speedExceededPolicy';

describe('speedExceededPolicy (finding T10-03)', () => {
    describe('isSpeedExceededForZone', () => {
        it.each(['parque', 'taller', 'zona_sensible'] as const)(
            'nunca genera violación dentro de %s, sin importar la velocidad',
            (zone) => {
                expect(isSpeedExceededForZone(0, zone)).toBe(false);
                expect(isSpeedExceededForZone(30, zone)).toBe(false);
                expect(isSpeedExceededForZone(120, zone)).toBe(false);
                expect(isSpeedExceededForZone(500, zone)).toBe(false);
            },
        );

        it('fuera del recinto solo hay violación sobre el límite fallback', () => {
            expect(isSpeedExceededForZone(FUERA_FALLBACK_LIMIT_KMH, 'fuera')).toBe(false);
            expect(isSpeedExceededForZone(FUERA_FALLBACK_LIMIT_KMH + 0.1, 'fuera')).toBe(true);
            expect(isSpeedExceededForZone(120, 'fuera')).toBe(true);
        });

        it('zona desconocida se trata como dentro de recinto (no genera violación)', () => {
            expect(isSpeedExceededForZone(200, 'otra' as unknown as 'fuera')).toBe(false);
        });
    });

    describe('speedExcessForZone', () => {
        it.each(['parque', 'taller', 'zona_sensible'] as const)(
            'devuelve 0 dentro de %s, sin importar la velocidad',
            (zone) => {
                expect(speedExcessForZone(0, zone)).toBe(0);
                expect(speedExcessForZone(300, zone)).toBe(0);
            },
        );

        it('fuera del recinto devuelve exceso positivo o 0 (nunca negativo)', () => {
            expect(speedExcessForZone(50, 'fuera')).toBe(0);
            expect(speedExcessForZone(FUERA_FALLBACK_LIMIT_KMH, 'fuera')).toBe(0);
            expect(speedExcessForZone(95, 'fuera')).toBe(15);
        });

        it('zona desconocida devuelve 0', () => {
            expect(speedExcessForZone(200, 'otra' as unknown as 'fuera')).toBe(0);
        });
    });
});
