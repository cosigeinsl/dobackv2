/**
 * ✅ PLASMA: Fixtures Reutilizables para Tests
 * 
 * Fixtures predefinidos para tests (lentes, sesiones, eventos, etc.)
 */

import { createTestLens, createTestSession, createTestOrganization, createTestUser, createTestVehicle } from '../utils/testDatabase';

/**
 * Fixture: Lente por defecto
 */
export async function getDefaultLensFixture(organizationId?: string) {
    return await createTestLens(organizationId, {
        name: 'DEFAULT_LENS_FIXTURE',
        version: '1.0',
        config: {
            thresholds: {
                event: 0.50,
                grave: 0.20,
                moderada: 0.35,
                leve: 0.50
            },
            rules: {
                episodeGapMs: 700,
                maxEpisodeMs: 30000
            }
        },
        isDefault: true
    });
}

/**
 * Fixture: Lente conservador (umbrales más altos)
 */
export async function getConservativeLensFixture(organizationId?: string) {
    return await createTestLens(organizationId, {
        name: 'CONSERVATIVE_LENS_FIXTURE',
        version: '1.0',
        config: {
            thresholds: {
                event: 0.40,      // Más estricto
                grave: 0.15,      // Más estricto
                moderada: 0.30,   // Más estricto
                leve: 0.40        // Más estricto
            },
            rules: {
                episodeGapMs: 1000,  // Gap más largo
                maxEpisodeMs: 20000   // Episodio más corto
            }
        },
        isDefault: false
    });
}

/**
 * Fixture: Lente agresivo (umbrales más bajos)
 */
export async function getAggressiveLensFixture(organizationId?: string) {
    return await createTestLens(organizationId, {
        name: 'AGGRESSIVE_LENS_FIXTURE',
        version: '1.0',
        config: {
            thresholds: {
                event: 0.60,      // Menos estricto
                grave: 0.25,       // Menos estricto
                moderada: 0.40,   // Menos estricto
                leve: 0.60        // Menos estricto
            },
            rules: {
                episodeGapMs: 500,   // Gap más corto
                maxEpisodeMs: 40000   // Episodio más largo
            }
        },
        isDefault: false
    });
}

/**
 * Fixture: Sesión completa con GPS válido
 */
export async function getSessionWithGPSFixture() {
    const org = await createTestOrganization();
    const user = await createTestUser(org.id);
    const vehicle = await createTestVehicle(org.id);
    const session = await createTestSession(org.id, user.id, vehicle.id);
    
    return {
        organizationId: org.id,
        userId: user.id,
        vehicleId: vehicle.id,
        sessionId: session.id,
        // Datos adicionales
        hasGPS: true,
        gpsQuality: 85.5 // Porcentaje GPS válido
    };
}

/**
 * Fixture: Sesión sin GPS
 */
export async function getSessionWithoutGPSFixture() {
    const org = await createTestOrganization();
    const user = await createTestUser(org.id);
    const vehicle = await createTestVehicle(org.id);
    const session = await createTestSession(org.id, user.id, vehicle.id);
    
    return {
        organizationId: org.id,
        userId: user.id,
        vehicleId: vehicle.id,
        sessionId: session.id,
        hasGPS: false,
        gpsQuality: 0
    };
}

/**
 * Fixture: Evento GRAVE
 */
export function getGraveEventFixture(sessionId: string, lensId: string, timestamp: Date = new Date()) {
    return {
        sessionId,
        timestamp,
        type: 'VUELCO_LATERAL_DERECHA',
        severity: 'GRAVE',
        lat: 40.4168,
        lon: -3.7038,
        speed: 60.5,
        confidence: 0.85,
        lensId,
        si: 0.15 // SI bajo = grave
    };
}

/**
 * Fixture: Evento MODERADA
 */
export function getModerateEventFixture(sessionId: string, lensId: string, timestamp: Date = new Date()) {
    return {
        sessionId,
        timestamp,
        type: 'DERIVA_PELIGROSA',
        severity: 'MODERADA',
        lat: 40.4168,
        lon: -3.7038,
        speed: 45.0,
        confidence: 0.75,
        lensId,
        si: 0.30 // SI moderado
    };
}

/**
 * Fixture: Evento LEVE
 */
export function getLightEventFixture(sessionId: string, lensId: string, timestamp: Date = new Date()) {
    return {
        sessionId,
        timestamp,
        type: 'FRENADA_BRUSCA',
        severity: 'LEVE',
        lat: 40.4168,
        lon: -3.7038,
        speed: 35.0,
        confidence: 0.70,
        lensId,
        si: 0.45 // SI leve
    };
}

/**
 * Fixture: Evidence de correlación temporal
 */
export function getTemporalCorrelationEvidenceFixture(
    sessionId: string,
    metadata: {
        offsetMs: number;
        offsetSec: number;
        confidence: number;
        stability: number;
    }
) {
    return {
        sessionId,
        type: 'TEMPORAL_CORRELATION',
        confidence: metadata.confidence,
        method: 'OFFSET_MEDIAN',
        metadata: {
            offsetMs: metadata.offsetMs,
            offsetSec: metadata.offsetSec,
            offsetStability: metadata.stability,
            estimatedOffsetMsMedian: metadata.offsetMs
        },
        validated: {
            passed: true,
            validations: ['OFFSET_SEVERO', 'CONFIANZA_SUFICIENTE'],
            timestamp: new Date().toISOString()
        }
    };
}

/**
 * Fixture: Evidence de correlación GPS
 */
export function getGPSCorrelationEvidenceFixture(
    sessionId: string,
    eventId: string,
    gpsMeasurementId: string,
    proximitySeconds: number
) {
    return {
        sessionId,
        eventId,
        gpsMeasurementId,
        type: 'GPS_CORRELATION',
        confidence: proximitySeconds <= 5 ? 0.9 : proximitySeconds <= 15 ? 0.8 : 0.7,
        method: 'TEMPORAL_WINDOW',
        metadata: {
            proximitySeconds,
            gpsSatellites: 8,
            gpsHdop: 1.5
        }
    };
}
