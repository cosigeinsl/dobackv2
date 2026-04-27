/**
 * ✅ PLASMA: Factory de Datos de Prueba
 * 
 * Factories para crear datos de prueba con confidence, lensId, Evidence, etc.
 */

import { Prisma, PrismaClient } from '@prisma/client';
import { getTestPrisma } from './testDatabase';

/**
 * Crea medición GPS de prueba con confidence
 */
export async function createGPSMeasurement(data: {
    sessionId: string;
    timestamp: Date;
    latitude: number;
    longitude: number;
    altitude?: number;
    speed?: number;
    satellites?: number;
    hdop?: number;
    confidence?: number;
}): Promise<{ id: string }> {
    const prisma = getTestPrisma();
    
    const measurement = await prisma.gpsMeasurement.create({
        data: {
            sessionId: data.sessionId,
            timestamp: data.timestamp,
            latitude: data.latitude,
            longitude: data.longitude,
            altitude: data.altitude || 0,
            speed: data.speed || 0,
            satellites: data.satellites || 8,
            hdop: data.hdop || 1.5,
            confidence: data.confidence ?? calculateGPSConfidence(
                data.satellites || 8,
                data.hdop || 1.5,
                data.speed || 0
            ),
            updatedAt: new Date()
        }
    });
    
    return { id: measurement.id };
}

/**
 * Crea medición de Estabilidad de prueba con confidence
 */
export async function createStabilityMeasurement(data: {
    sessionId: string;
    timestamp: Date;
    ax: number;
    ay: number;
    az: number;
    gx: number;
    gy: number;
    gz: number;
    si: number;
    confidence?: number;
}): Promise<{ id: string }> {
    const prisma = getTestPrisma();
    
    const measurement = await prisma.stabilityMeasurement.create({
        data: {
            sessionId: data.sessionId,
            timestamp: data.timestamp,
            ax: data.ax,
            ay: data.ay,
            az: data.az,
            gx: data.gx,
            gy: data.gy,
            gz: data.gz,
            si: data.si,
            confidence: data.confidence ?? calculateStabilityConfidence(data.si, true),
            updatedAt: new Date()
        }
    });
    
    return { id: measurement.id };
}

/**
 * Crea evento de estabilidad de prueba con confidence y lensId
 */
export async function createStabilityEvent(data: {
    sessionId: string;
    timestamp: Date;
    type: string;
    severity: string;
    lat?: number;
    lon?: number;
    speed?: number;
    confidence?: number;
    lensId?: string;
    si?: number;
}): Promise<{ id: string }> {
    const prisma = getTestPrisma();
    
    const event = await prisma.stability_events.create({
        data: {
            session_id: data.sessionId,
            timestamp: data.timestamp,
            type: data.type,
            severity: data.severity,
            lat: data.lat,
            lon: data.lon,
            speed: data.speed,
            confidence: data.confidence ?? 0.8,
            lensId: data.lensId,
            details: data.si !== undefined ? { si: data.si } : {}
        }
    });
    
    return { id: event.id };
}

/**
 * Crea Evidence de prueba
 */
export async function createEvidence(data: {
    sessionId: string;
    type: string;
    confidence: number;
    method: string;
    gpsMeasurementId?: string;
    stabilityMeasurementId?: string;
    eventId?: string;
    metadata?: Prisma.InputJsonValue;
    validated?: Prisma.InputJsonValue;
}): Promise<{ id: string }> {
    const prisma = getTestPrisma();
    
    const evidence = await prisma.evidence.create({
        data: {
            sessionId: data.sessionId,
            type: data.type,
            confidence: data.confidence,
            method: data.method,
            gpsMeasurementId: data.gpsMeasurementId,
            stabilityMeasurementId: data.stabilityMeasurementId,
            eventId: data.eventId,
            metadata: data.metadata,
            validated: data.validated
        }
    });
    
    return { id: evidence.id };
}

/**
 * Crea AuditLog de prueba
 */
export async function createAuditLog(data: {
    decision: string;
    who?: string;
    what: Prisma.InputJsonValue;
    why?: string;
    confidence?: number;
    organizationId?: string;
    sessionId?: string;
}): Promise<{ id: string }> {
    const prisma = getTestPrisma();
    
    const auditLog = await prisma.auditLog.create({
        data: {
            decision: data.decision,
            who: data.who || 'SYSTEM',
            what: data.what,
            why: data.why,
            confidence: data.confidence,
            organizationId: data.organizationId,
            sessionId: data.sessionId
        }
    });
    
    return { id: auditLog.id };
}

/**
 * Calcula confianza GPS (misma lógica que en parser)
 */
function calculateGPSConfidence(satellites: number, hdop: number, speed: number): number {
    let confidence = 0.5;
    
    if (satellites >= 8) confidence += 0.3;
    else if (satellites >= 6) confidence += 0.2;
    else if (satellites >= 4) confidence += 0.1;
    else if (satellites < 4) confidence -= 0.1;
    
    if (hdop < 1.0) confidence += 0.15;
    else if (hdop < 2.0) confidence += 0.1;
    else if (hdop < 3.0) confidence += 0.05;
    else if (hdop >= 5.0) confidence -= 0.1;
    
    if (speed >= 0 && speed <= 200) confidence += 0.05;
    else if (speed > 200) confidence -= 0.2;
    
    return Math.max(0.0, Math.min(1.0, confidence));
}

/**
 * Calcula confianza Estabilidad (misma lógica que en parser)
 */
function calculateStabilityConfidence(si: number, siValidated: boolean): number {
    let confidence = 0.7;
    
    if (siValidated && si >= 0 && si <= 1) {
        confidence += 0.2;
    } else if (si >= 0 && si <= 1) {
        confidence += 0.1;
    } else {
        confidence -= 0.2;
    }
    
    if (si >= 0.5 && si <= 1.0) {
        confidence += 0.1;
    }
    
    return Math.max(0.0, Math.min(1.0, confidence));
}
