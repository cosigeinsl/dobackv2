/**
 * Test de integración contra Valhalla local (plan Speed Limit Auditable System)
 * Requiere Valhalla en localhost:8002 con tiles Madrid/España
 */
import { getTraceAttributes } from '../../services/MapMatchingService';
import { config } from '../../config/env';
import { isLimitPlausible, resolveLimit20WithEvidence } from '../../services/speedAnalyzer';

const MADRID_POINTS = [
    { name: 'Gran Vía', lat: 40.4195, lon: -3.7038, expectedLimit: 50 },
    { name: 'Calle Alcalá', lat: 40.4165, lon: -3.6998, expectedLimit: 30 },
    { name: 'M-30', lat: 40.435, lon: -3.68, expectedLimit: 90 },
    { name: 'Plaza del Sol', lat: 40.4165, lon: -3.7038, expectedLimit: 20 },
    { name: 'Calle Mayor', lat: 40.4158, lon: -3.7084, expectedLimit: 30 }
];

describe('Valhalla Speed Limit Integration', () => {
    beforeAll(() => {
        if (!config.valhalla.enabled) {
            console.warn('Valhalla no habilitado. Saltando tests de integración.');
        }
    });

    it.each(MADRID_POINTS)(
        'debe obtener respuesta Valhalla para $name',
        async ({ name, lat, lon }) => {
            if (!config.valhalla.enabled) return;
            const points = [{ lat, lon }, { lat: lat + 0.0001, lon: lon + 0.0001 }];
            const result = await getTraceAttributes(points);
            if (result.valhallaFailed) {
                console.warn(`Valhalla falló para ${name}, skipping`);
                return;
            }
            expect(result.results).toBeDefined();
            expect(result.results?.length).toBeGreaterThan(0);
            const r = result.results![0];
            expect(r).toHaveProperty('speedLimit');
            expect(r).toHaveProperty('wayId');
        },
        15000
    );

    it('regression: 20 en Calle Alcalá no debe ser el límite por defecto', async () => {
        const { isLimitPlausible } = await import('../../services/speedAnalyzer');
        expect(isLimitPlausible(20, 'tertiary', 45)).toBe(false);
    });
});

describe('resolveLimit20WithEvidence', () => {
    it('no debe asignar 20 en primary/secondary/residential sin maxspeed=20 explícito', () => {
        expect(resolveLimit20WithEvidence(20, { highway: 'primary' }).finalLimit).toBe(30);
        expect(resolveLimit20WithEvidence(20, { highway: 'secondary' }).finalLimit).toBe(30);
        expect(resolveLimit20WithEvidence(20, { highway: 'residential' }).finalLimit).toBe(30);
        expect(resolveLimit20WithEvidence(20, { highway: 'tertiary' }).finalLimit).toBe(30);
    });

    it('debe asignar 20 solo en living_street o con maxspeed=20 explícito', () => {
        expect(resolveLimit20WithEvidence(20, { highway: 'living_street' }).finalLimit).toBe(20);
        expect(resolveLimit20WithEvidence(20, { highway: 'living_street' }).plausible).toBe(true);
        expect(resolveLimit20WithEvidence(20, { maxspeed: 20, highway: 'residential' }).finalLimit).toBe(20);
        expect(resolveLimit20WithEvidence(20, { highway: 'pedestrian' }).finalLimit).toBe(20);
        expect(resolveLimit20WithEvidence(20, { highway: 'service' }).finalLimit).toBe(20);
    });

    it('debe devolver el mismo límite si no es 20', () => {
        expect(resolveLimit20WithEvidence(30, { highway: 'residential' }).finalLimit).toBe(30);
        expect(resolveLimit20WithEvidence(50, {}).finalLimit).toBe(50);
    });
});

describe('isLimitPlausible', () => {
    it('no debe aceptar 20 en highway primary/secondary/residential', () => {
        expect(isLimitPlausible(20, 'primary', 25)).toBe(false);
        expect(isLimitPlausible(20, 'secondary', 25)).toBe(false);
        expect(isLimitPlausible(20, 'residential', 25)).toBe(false);
        expect(isLimitPlausible(20, 'tertiary', 45)).toBe(false);
    });

    it('debe aceptar 20 en living_street/pedestrian/service', () => {
        expect(isLimitPlausible(20, 'living_street', 15)).toBe(true);
        expect(isLimitPlausible(20, 'pedestrian', 10)).toBe(true);
        expect(isLimitPlausible(20, 'service', 18)).toBe(true);
    });
});
