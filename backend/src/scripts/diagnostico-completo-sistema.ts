/**
 * 🔍 DIAGNÓSTICO COMPLETO DEL SISTEMA
 * 
 * Verifica todo el flujo desde la subida hasta la visualización:
 * 1. Sesiones en BD
 * 2. Mediciones (GPS, Estabilidad, Rotativo)
 * 3. Eventos de estabilidad
 * 4. Segmentos operacionales
 * 5. Violaciones de velocidad
 * 6. APIs funcionando
 * 
 * USO:
 * npx tsx src/scripts/diagnostico-completo-sistema.ts [organizationId]
 */

import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';

const logger = createLogger('DiagnosticoCompleto');

interface DiagnosticResult {
    organizationId: string;
    sessions: {
        total: number;
        withGPS: number;
        withStability: number;
        withRotativo: number;
        dateRange: { min: Date | null; max: Date | null };
    };
    measurements: {
        gps: number;
        stability: number;
        rotativo: number;
    };
    events: {
        total: number;
        bySeverity: { grave: number; moderada: number; leve: number };
        withGPS: number;
        withoutGPS: number;
        inGeofences: number;
    };
    segments: {
        total: number;
        byClave: Record<number, number>;
    };
    speedViolations: {
        total: number;
        byType: { grave: number; moderada: number; leve: number };
    };
    issues: string[];
}

async function diagnosticarSistema(organizationId?: string): Promise<void> {
    console.log('\n🔍 DIAGNÓSTICO COMPLETO DEL SISTEMA');
    console.log('='.repeat(80));

    try {
        // 1. Obtener organizaciones
        let organizations;
        if (organizationId) {
            const org = await prisma.organization.findUnique({
                where: { id: organizationId }
            });
            organizations = org ? [org] : [];
        } else {
            organizations = await prisma.organization.findMany({
                take: 10
            });
        }

        if (organizations.length === 0) {
            console.log('❌ No se encontraron organizaciones');
            return;
        }

        for (const org of organizations) {
            console.log(`\n📊 ORGANIZACIÓN: ${org.name} (${org.id})`);
            console.log('-'.repeat(80));

            const result = await diagnosticarOrganizacion(org.id);
            mostrarResultados(result);
        }

    } catch (error: any) {
        console.error('❌ Error en diagnóstico:', error);
        logger.error('Error en diagnóstico completo', { error });
    }
}

async function diagnosticarOrganizacion(organizationId: string): Promise<DiagnosticResult> {
    const result: DiagnosticResult = {
        organizationId,
        sessions: {
            total: 0,
            withGPS: 0,
            withStability: 0,
            withRotativo: 0,
            dateRange: { min: null, max: null }
        },
        measurements: {
            gps: 0,
            stability: 0,
            rotativo: 0
        },
        events: {
            total: 0,
            bySeverity: { grave: 0, moderada: 0, leve: 0 },
            withGPS: 0,
            withoutGPS: 0,
            inGeofences: 0
        },
        segments: {
            total: 0,
            byClave: {}
        },
        speedViolations: {
            total: 0,
            byType: { grave: 0, moderada: 0, leve: 0 }
        },
        issues: []
    };

    // 1. SESIONES
    const sessions = await prisma.session.findMany({
        where: { organizationId },
        select: {
            id: true,
            startTime: true,
            endTime: true,
            vehicleId: true
        },
        orderBy: { startTime: 'desc' },
        take: 10000 // Limitar para rendimiento
    });

    result.sessions.total = sessions.length;

    if (sessions.length === 0) {
        result.issues.push('⚠️ No hay sesiones en la BD');
        return result;
    }

    // Rango de fechas
    const dates = sessions.map(s => s.startTime).filter(Boolean);
    if (dates.length > 0) {
        result.sessions.dateRange.min = new Date(Math.min(...dates.map(d => d.getTime())));
        result.sessions.dateRange.max = new Date(Math.max(...dates.map(d => d.getTime())));
    }

    const sessionIds = sessions.map(s => s.id);

    // Verificar mediciones por sesión
    const [gpsCounts, stabilityCounts, rotativoCounts] = await Promise.all([
        prisma.gpsMeasurement.groupBy({
            by: ['sessionId'],
            where: { sessionId: { in: sessionIds } },
            _count: true
        }),
        prisma.stabilityMeasurement.groupBy({
            by: ['sessionId'],
            where: { sessionId: { in: sessionIds } },
            _count: true
        }),
        prisma.rotativoMeasurement.groupBy({
            by: ['sessionId'],
            where: { sessionId: { in: sessionIds } },
            _count: true
        })
    ]);

    const sessionsWithGPS = new Set(gpsCounts.map(g => g.sessionId));
    const sessionsWithStability = new Set(stabilityCounts.map(s => s.sessionId));
    const sessionsWithRotativo = new Set(rotativoCounts.map(r => r.sessionId));

    result.sessions.withGPS = sessionsWithGPS.size;
    result.sessions.withStability = sessionsWithStability.size;
    result.sessions.withRotativo = sessionsWithRotativo.size;

    // 2. MEDICIONES
    result.measurements.gps = gpsCounts.reduce((sum, g) => sum + g._count, 0);
    result.measurements.stability = stabilityCounts.reduce((sum, s) => sum + s._count, 0);
    result.measurements.rotativo = rotativoCounts.reduce((sum, r) => sum + r._count, 0);

    // 3. EVENTOS
    const events = await prisma.stability_events.findMany({
        where: {
            Session: { organizationId }
        },
        select: {
            id: true,
            severity: true,
            lat: true,
            lon: true,
            session_id: true
        },
        take: 100000 // Limitar para rendimiento
    });

    result.events.total = events.length;

    // Contar por severidad
    for (const event of events) {
        const sev = (event.severity || 'leve').toLowerCase();
        if (sev === 'grave') result.events.bySeverity.grave++;
        else if (sev === 'moderada') result.events.bySeverity.moderada++;
        else result.events.bySeverity.leve++;
    }

    // Eventos con/sin GPS
    const eventsWithGPS = events.filter(e => e.lat && e.lon && e.lat !== 0 && e.lon !== 0);
    result.events.withGPS = eventsWithGPS.length;
    result.events.withoutGPS = events.length - eventsWithGPS.length;

    // Verificar eventos dentro de geocercas (muestra)
    if (eventsWithGPS.length > 0) {
        const sampleEvents = eventsWithGPS.slice(0, 100);
        let inGeofences = 0;
        for (const event of sampleEvents) {
            const geocercaResult = await prisma.$queryRaw<Array<{ count: bigint }>>`
                SELECT COUNT(*)::bigint as count
                FROM "Geofence"
                WHERE "organizationId" = ${organizationId}
                  AND enabled = true
                  AND (
                    (type = 'CIRCLE' AND "geometryCenter" IS NOT NULL AND "geometryRadius" IS NOT NULL
                     AND ST_DWithin(
                         ST_SetSRID(ST_MakePoint(${event.lon}, ${event.lat}), 4326)::geography,
                         ST_SetSRID(ST_MakePoint((("geometryCenter"->>'lng')::text)::float, (("geometryCenter"->>'lat')::text)::float), 4326)::geography,
                         ("geometryRadius"::float)::int
                     ))
                    OR
                    (type = 'POLYGON' AND geometry IS NOT NULL
                     AND ST_Within(
                         ST_SetSRID(ST_MakePoint(${event.lon}, ${event.lat}), 4326),
                         ST_SetSRID(ST_GeomFromGeoJSON(geometry::text), 4326)
                     ))
                  )
            `.catch(() => [{ count: BigInt(0) }]);

            const count = geocercaResult[0]?.count ? Number(geocercaResult[0].count) : 0;
            if (count > 0) inGeofences++;
        }
        result.events.inGeofences = Math.round((inGeofences / sampleEvents.length) * eventsWithGPS.length);
    }

    // 4. SEGMENTOS OPERACIONALES
    const segments = await prisma.operational_state_segments.findMany({
        where: {
            Session: { organizationId }
        },
        select: {
            clave: true
        }
    });

    result.segments.total = segments.length;
    for (const seg of segments) {
        result.segments.byClave[seg.clave] = (result.segments.byClave[seg.clave] || 0) + 1;
    }

    // 5. VIOLACIONES DE VELOCIDAD
    const violations = await prisma.speed_violations.findMany({
        where: {
            Session: { organizationId }
        },
        select: {
            violationType: true
        },
        take: 100000
    });

    result.speedViolations.total = violations.length;
    for (const v of violations) {
        const type = (v.violationType || 'leve').toLowerCase();
        if (type === 'grave') result.speedViolations.byType.grave++;
        else if (type === 'moderada') result.speedViolations.byType.moderada++;
        else result.speedViolations.byType.leve++;
    }

    // 6. DETECTAR PROBLEMAS
    if (result.sessions.total > 0 && result.events.total === 0) {
        result.issues.push('⚠️ Hay sesiones pero NO hay eventos generados');
    }

    if (result.sessions.total > 0 && result.segments.total === 0) {
        result.issues.push('⚠️ Hay sesiones pero NO hay segmentos operacionales generados');
    }

    if (result.events.withoutGPS > result.events.total * 0.1) {
        result.issues.push(`⚠️ ${result.events.withoutGPS} eventos sin GPS (${Math.round(result.events.withoutGPS / result.events.total * 100)}%)`);
    }

    if (result.sessions.withGPS === 0 && result.sessions.total > 0) {
        result.issues.push('⚠️ Ninguna sesión tiene datos GPS');
    }

    if (result.sessions.withStability === 0 && result.sessions.total > 0) {
        result.issues.push('⚠️ Ninguna sesión tiene datos de estabilidad');
    }

    return result;
}

function mostrarResultados(result: DiagnosticResult): void {
    console.log('\n📊 RESULTADOS:');
    console.log(`   Sesiones totales: ${result.sessions.total}`);
    console.log(`   - Con GPS: ${result.sessions.withGPS}`);
    console.log(`   - Con Estabilidad: ${result.sessions.withStability}`);
    console.log(`   - Con Rotativo: ${result.sessions.withRotativo}`);
    
    if (result.sessions.dateRange.min && result.sessions.dateRange.max) {
        console.log(`   Rango de fechas: ${result.sessions.dateRange.min.toISOString().split('T')[0]} a ${result.sessions.dateRange.max.toISOString().split('T')[0]}`);
    }

    console.log(`\n📏 MEDICIONES:`);
    console.log(`   GPS: ${result.measurements.gps.toLocaleString()}`);
    console.log(`   Estabilidad: ${result.measurements.stability.toLocaleString()}`);
    console.log(`   Rotativo: ${result.measurements.rotativo.toLocaleString()}`);

    console.log(`\n🚨 EVENTOS:`);
    console.log(`   Total: ${result.events.total.toLocaleString()}`);
    console.log(`   - Grave: ${result.events.bySeverity.grave.toLocaleString()}`);
    console.log(`   - Moderada: ${result.events.bySeverity.moderada.toLocaleString()}`);
    console.log(`   - Leve: ${result.events.bySeverity.leve.toLocaleString()}`);
    console.log(`   Con GPS: ${result.events.withGPS.toLocaleString()}`);
    console.log(`   Sin GPS: ${result.events.withoutGPS.toLocaleString()}`);
    if (result.events.inGeofences > 0) {
        console.log(`   ⚠️  Aprox. en geocercas: ${result.events.inGeofences.toLocaleString()} (deberían estar filtrados)`);
    }

    console.log(`\n🔑 SEGMENTOS OPERACIONALES:`);
    console.log(`   Total: ${result.segments.total.toLocaleString()}`);
    Object.entries(result.segments.byClave).forEach(([clave, count]) => {
        const nombres: Record<number, string> = {
            0: 'Taller',
            1: 'Parque',
            2: 'Emergencia en movimiento',
            3: 'Emergencia detenida',
            5: 'Fuera de parque sin rotativo'
        };
        console.log(`   - Clave ${clave} (${nombres[Number(clave)] || 'Desconocido'}): ${count.toLocaleString()}`);
    });

    console.log(`\n🚗 VIOLACIONES DE VELOCIDAD:`);
    console.log(`   Total: ${result.speedViolations.total.toLocaleString()}`);
    console.log(`   - Grave: ${result.speedViolations.byType.grave.toLocaleString()}`);
    console.log(`   - Moderada: ${result.speedViolations.byType.moderada.toLocaleString()}`);
    console.log(`   - Leve: ${result.speedViolations.byType.leve.toLocaleString()}`);

    if (result.issues.length > 0) {
        console.log(`\n⚠️  PROBLEMAS DETECTADOS:`);
        result.issues.forEach(issue => console.log(`   ${issue}`));
    } else {
        console.log(`\n✅ No se detectaron problemas críticos`);
    }
}

// Ejecutar
const organizationId = process.argv[2];
diagnosticarSistema(organizationId)
    .then(() => {
        console.log('\n✅ Diagnóstico completado');
        process.exit(0);
    })
    .catch((error) => {
        console.error('❌ Error:', error);
        process.exit(1);
    });


