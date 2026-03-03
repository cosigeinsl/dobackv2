/**
 * Test controlado: puntoDentroAlgunaGeocerca debe descartar episodios dentro de geocercas
 */
import { puntoDentroAlgunaGeocerca, mapGeofencesToCheck, type GeofenceCheck } from '../utils/geofencePointCheck';

describe('puntoDentroAlgunaGeocerca', () => {
    const geocercaParque: GeofenceCheck = {
        type: 'CIRCLE',
        center: { lat: 40.42, lng: -3.70 },
        radius: 500
    };

    it('debe retornar true cuando el punto está dentro del círculo', () => {
        const dentro = puntoDentroAlgunaGeocerca(40.421, -3.701, [geocercaParque]);
        expect(dentro).toBe(true);
    });

    it('debe retornar false cuando el punto está fuera del círculo', () => {
        const fuera = puntoDentroAlgunaGeocerca(40.50, -3.80, [geocercaParque]);
        expect(fuera).toBe(false);
    });

    it('debe soportar geometryCenter con coordinates [lng, lat]', () => {
        const geocercas = mapGeofencesToCheck([
            {
                type: 'CIRCLE',
                geometryCenter: { type: 'Point', coordinates: [-3.70, 40.42] },
                geometryRadius: 500,
                geometry: null
            }
        ]);
        expect(geocercas).toHaveLength(1);
        expect(geocercas[0].center).toEqual({ lat: 40.42, lng: -3.70 });
        const dentro = puntoDentroAlgunaGeocerca(40.421, -3.701, geocercas);
        expect(dentro).toBe(true);
    });

    it('debe soportar geometryCenter con { lat, lng }', () => {
        const geocercas = mapGeofencesToCheck([
            {
                type: 'CIRCLE',
                geometryCenter: { lat: 40.42, lng: -3.70 },
                geometryRadius: 500,
                geometry: null
            }
        ]);
        expect(geocercas).toHaveLength(1);
        const dentro = puntoDentroAlgunaGeocerca(40.421, -3.701, geocercas);
        expect(dentro).toBe(true);
    });
});
