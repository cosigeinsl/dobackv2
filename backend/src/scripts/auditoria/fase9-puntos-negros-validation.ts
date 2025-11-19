/**
 * 🔍 FASE 9 - AUDITORÍA DE PUNTOS NEGROS (HOTSPOTS)
 * 
 * ⚠️ REGLAS OBLIGATORIAS:
 * 1. Usar SOLO eventos validados en FASE 8 con GPS y coordenadas válidas
 * 2. Agrupación espacial con tolerancia ≈ 15 m (radio fijo de 15 m con Haversine)
 * 3. Métricas por cluster: eventosTotales, eventos por severidad, velocidadMedia, vehículos distintos, sesiones distintas
 * 4. Umbrales de relevancia: eventosTotales ≥ 3 o eventosGraves ≥ 1
 * 5. NO corregir datos para crear clusters artificiales
 * 6. Resultado es diagnóstico, no oficial
 * 
 * IMPORTANTE: Esta auditoría valida la mecánica de agrupación, aunque haya pocos eventos.
 * El objetivo es que la tubería esté perfecta para cuando haya más meses y más vehículos.
 */

import { PrismaClient } from '@prisma/client';
import { mkdirSync, writeFileSync, readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const prisma = new PrismaClient();

// Logger simple para scripts
const logger = {
    info: (msg: string, meta?: any) => console.log(`[INFO] ${msg}`, meta || ''),
    warn: (msg: string, meta?: any) => console.warn(`[WARN] ${msg}`, meta || ''),
    error: (msg: string, meta?: any) => console.error(`[ERROR] ${msg}`, meta || '')
};

interface HotspotReport {
    summary: {
        totalEventsUsed: number;
        totalClusters: number;
        clustersWithMultipleEvents: number; // ≥2 eventos
        relevantClusters: number; // eventosTotales ≥ 3 o eventosGraves ≥ 1
        method: string; // "radio_fijo_15m" o "h3_nivel_12"
        toleranceMeters: number;
    };
    clusters: Array<{
        clusterId: string;
        latCentro: number;
        lonCentro: number;
        eventosTotales: number;
        eventosBySeverity: {
            GRAVE: number;
            MODERADA: number;
            LEVE: number;
        };
        velocidadMediaEnEventos: number | null;
        vehiculosDistintos: number;
        sesionesDistintas: number;
        eventos: Array<{
            eventId: string;
            sessionId: string;
            vehicleIdentifier: string;
            timestamp: Date;
            si: number;
            severity: 'GRAVE' | 'MODERADA' | 'LEVE';
            lat: number;
            lon: number;
            speedKmh: number | null;
        }>;
        relevante: boolean;
    }>;
    metadata: {
        fechaEjecucion: string;
        version: string;
        ambito: string;
        notaImportante: string;
        fase8ReportPath: string;
        limitaciones: string;
    };
}

// ============================================================================
// FUNCIÓN HAVERSINE PARA DISTANCIA
// ============================================================================

const EARTH_RADIUS_KM = 6371;

function toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
}

function haversineDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
): number {
    const dLat = toRadians(lat2 - lat1);
    const dLon = toRadians(lon2 - lon1);

    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return EARTH_RADIUS_KM * c * 1000; // Convertir a metros
}

// ============================================================================
// AGRUPACIÓN ESPACIAL (RADIO FIJO 15 M)
// ============================================================================

const CLUSTER_RADIUS_METERS = 15; // Tolerancia espacial

interface EventWithGPS {
    eventId: string;
    sessionId: string;
    vehicleIdentifier: string;
    timestamp: Date;
    si: number;
    severity: 'GRAVE' | 'MODERADA' | 'LEVE';
    lat: number;
    lon: number;
    speedKmh: number | null;
}

interface Cluster {
    clusterId: string;
    latCentro: number;
    lonCentro: number;
    eventos: EventWithGPS[];
}

/**
 * Agrupa eventos por proximidad espacial usando radio fijo de 15 m
 */
function clusterEventsByRadius(
    events: EventWithGPS[]
): Cluster[] {
    const clusters: Cluster[] = [];

    for (const event of events) {
        let assigned = false;

        // Buscar cluster existente dentro del radio
        for (const cluster of clusters) {
            const distance = haversineDistance(
                cluster.latCentro,
                cluster.lonCentro,
                event.lat,
                event.lon
            );

            if (distance <= CLUSTER_RADIUS_METERS) {
                // Agregar evento al cluster existente
                cluster.eventos.push(event);
                
                // Recalcular centroide (promedio de coordenadas)
                cluster.latCentro = cluster.eventos.reduce((sum, e) => sum + e.lat, 0) / cluster.eventos.length;
                cluster.lonCentro = cluster.eventos.reduce((sum, e) => sum + e.lon, 0) / cluster.eventos.length;
                
                assigned = true;
                break;
            }
        }

        // Si no se asignó a ningún cluster, crear uno nuevo
        if (!assigned) {
            clusters.push({
                clusterId: `cluster_${clusters.length + 1}`,
                latCentro: event.lat,
                lonCentro: event.lon,
                eventos: [event]
            });
        }
    }

    return clusters;
}

// ============================================================================
// CÁLCULO DE MÉTRICAS POR CLUSTER
// ============================================================================

function calculateClusterMetrics(cluster: Cluster): {
    eventosTotales: number;
    eventosBySeverity: {
        GRAVE: number;
        MODERADA: number;
        LEVE: number;
    };
    velocidadMediaEnEventos: number | null;
    vehiculosDistintos: number;
    sesionesDistintas: number;
    relevante: boolean;
} {
    const eventosTotales = cluster.eventos.length;

    const eventosBySeverity = {
        GRAVE: cluster.eventos.filter(e => e.severity === 'GRAVE').length,
        MODERADA: cluster.eventos.filter(e => e.severity === 'MODERADA').length,
        LEVE: cluster.eventos.filter(e => e.severity === 'LEVE').length
    };

    // Velocidad media
    const velocidades = cluster.eventos
        .map(e => e.speedKmh)
        .filter(v => v !== null && v !== undefined) as number[];
    
    const velocidadMediaEnEventos = velocidades.length > 0
        ? velocidades.reduce((sum, v) => sum + v, 0) / velocidades.length
        : null;

    // Vehículos distintos
    const vehiculosDistintos = new Set(cluster.eventos.map(e => e.vehicleIdentifier)).size;

    // Sesiones distintas
    const sesionesDistintas = new Set(cluster.eventos.map(e => e.sessionId)).size;

    // Relevancia: eventosTotales ≥ 3 o eventosGraves ≥ 1
    const relevante = eventosTotales >= 3 || eventosBySeverity.GRAVE >= 1;

    return {
        eventosTotales,
        eventosBySeverity,
        velocidadMediaEnEventos,
        vehiculosDistintos,
        sesionesDistintas,
        relevante
    };
}

// ============================================================================
// FUNCIÓN PRINCIPAL DE AUDITORÍA
// ============================================================================

async function auditFase9PuntosNegros(
    vehicleIdentifiers: string[],
    startDate: Date,
    endDate: Date,
    fase8ReportPath?: string
): Promise<HotspotReport> {
    logger.info('🔍 Iniciando FASE 9 - Auditoría de Puntos Negros', {
        vehiculos: vehicleIdentifiers,
        periodo: `${startDate.toISOString().split('T')[0]} a ${endDate.toISOString().split('T')[0]}`,
        nota: '⚠️ Esta auditoría valida la mecánica de agrupación, aunque haya pocos eventos'
    });

    // Cargar reporte de FASE 8 (para obtener eventos validados con GPS)
    let fase8Data: any = null;
    if (fase8ReportPath) {
        try {
            const fase8Content = readFileSync(fase8ReportPath, 'utf-8');
            fase8Data = JSON.parse(fase8Content);
            logger.info(`✅ Reporte FASE 8 cargado: ${fase8ReportPath}`);
        } catch (error: any) {
            logger.warn(`⚠️ No se pudo cargar reporte FASE 8: ${error.message}`);
        }
    }

    // Si no hay reporte FASE 8, buscar el más reciente
    if (!fase8Data) {
        try {
            const fs = await import('fs');
            const reportDir = join(__dirname, '../../../../docs/AUDITORIA/reportes');
            const files = fs.readdirSync(reportDir);
            const fase8Files = files.filter(f => f.startsWith('fase8-eventos-') && f.endsWith('.json'));
            if (fase8Files.length > 0) {
                fase8Files.sort().reverse();
                const latestFase8 = join(reportDir, fase8Files[0]);
                const fase8Content = readFileSync(latestFase8, 'utf-8');
                fase8Data = JSON.parse(fase8Content);
                logger.info(`✅ Reporte FASE 8 más reciente cargado: ${fase8Files[0]}`);
            }
        } catch (error: any) {
            logger.warn(`⚠️ No se encontró reporte FASE 8: ${error.message}`);
        }
    }

    const report: HotspotReport = {
        summary: {
            totalEventsUsed: 0,
            totalClusters: 0,
            clustersWithMultipleEvents: 0,
            relevantClusters: 0,
            method: 'radio_fijo_15m',
            toleranceMeters: CLUSTER_RADIUS_METERS
        },
        clusters: [],
        metadata: {
            fechaEjecucion: new Date().toISOString(),
            version: '2.1',
            ambito: `vehiculos: ${vehicleIdentifiers.join(',')} | periodo: ${startDate.toISOString().split('T')[0]} a ${endDate.toISOString().split('T')[0]}`,
            notaImportante: '⚠️ Esta auditoría valida la mecánica de agrupación espacial. Dataset actual (oct-2025, 3 vehículos, 34 eventos totales, 9 con GPS) → baja densidad, análisis orientado a validar la tubería, no a conclusiones de riesgo.',
            fase8ReportPath: fase8ReportPath || 'auto-detectado',
            limitaciones: 'Dataset pequeño: solo 9 eventos con GPS y coordenadas válidas. Esto puede ser insuficiente para generar puntos negros significativos, pero es suficiente para validar la tubería de puntos negros.'
        }
    };

    // Obtener vehículos
    const vehicles = await prisma.vehicle.findMany({
        where: {
            identifier: { in: vehicleIdentifiers }
        },
        select: { id: true, identifier: true, name: true }
    });

    if (vehicles.length === 0) {
        logger.error('❌ No se encontraron vehículos con los identificadores especificados');
        return report;
    }

    logger.info(`✅ Encontrados ${vehicles.length} vehículos: ${vehicles.map(v => v.identifier).join(', ')}`);

    // Extraer eventos validados de FASE 8 con GPS y coordenadas válidas
    const eventsWithGPS: EventWithGPS[] = [];

    if (fase8Data && fase8Data.sessions) {
        for (const session of fase8Data.sessions) {
            if (session.events) {
                for (const event of session.events) {
                    // Solo eventos con GPS encontrado y coordenadas válidas
                    if (event.gpsCorrelation?.found && 
                        event.lat !== null && event.lon !== null &&
                        event.lat !== 0 && event.lon !== 0 &&
                        !isNaN(event.lat) && !isNaN(event.lon)) {
                        
                        eventsWithGPS.push({
                            eventId: event.eventId,
                            sessionId: session.sessionId,
                            vehicleIdentifier: session.vehicleIdentifier,
                            timestamp: new Date(event.timestamp),
                            si: event.si,
                            severity: event.severity,
                            lat: event.lat,
                            lon: event.lon,
                            speedKmh: event.speedKmh
                        });
                    }
                }
            }
        }
    }

    logger.info(`✅ Eventos con GPS y coordenadas válidas: ${eventsWithGPS.length}`);

    if (eventsWithGPS.length === 0) {
        logger.warn('⚠️ No hay eventos con GPS y coordenadas válidas para generar puntos negros');
        return report;
    }

    report.summary.totalEventsUsed = eventsWithGPS.length;

    // Agrupar eventos por proximidad espacial
    const clusters = clusterEventsByRadius(eventsWithGPS);

    logger.info(`✅ Clusters generados: ${clusters.length}`);

    report.summary.totalClusters = clusters.length;

    // Calcular métricas para cada cluster
    for (const cluster of clusters) {
        const metrics = calculateClusterMetrics(cluster);

        report.clusters.push({
            clusterId: cluster.clusterId,
            latCentro: cluster.latCentro,
            lonCentro: cluster.lonCentro,
            eventosTotales: metrics.eventosTotales,
            eventosBySeverity: metrics.eventosBySeverity,
            velocidadMediaEnEventos: metrics.velocidadMediaEnEventos,
            vehiculosDistintos: metrics.vehiculosDistintos,
            sesionesDistintas: metrics.sesionesDistintas,
            eventos: cluster.eventos,
            relevante: metrics.relevante
        });

        // Actualizar contadores
        if (metrics.eventosTotales >= 2) {
            report.summary.clustersWithMultipleEvents++;
        }

        if (metrics.relevante) {
            report.summary.relevantClusters++;
        }
    }

    logger.info('✅ FASE 9 completada', {
        totalEventsUsed: report.summary.totalEventsUsed,
        totalClusters: report.summary.totalClusters,
        clustersWithMultipleEvents: report.summary.clustersWithMultipleEvents,
        relevantClusters: report.summary.relevantClusters
    });

    return report;
}

// Ejecutar si se llama directamente
const isMainModule = import.meta.url === `file://${process.argv[1]}` ||
    import.meta.url.endsWith(process.argv[1]?.replace(/\\/g, '/') || '') ||
    process.argv[1]?.includes('fase9-puntos-negros-validation');

if (isMainModule || process.argv.length > 2) {
    const vehicleIdentifiers = process.argv[2]?.split(',') || ['DOBACK023', 'DOBACK027', 'DOBACK028'];
    const startDateStr = process.argv[3] || '2025-10-01';
    const endDateStr = process.argv[4] || '2025-10-31';
    const fase8ReportPath = process.argv[5];

    const startDate = new Date(startDateStr);
    const endDate = new Date(endDateStr);
    endDate.setHours(23, 59, 59, 999);

    auditFase9PuntosNegros(vehicleIdentifiers, startDate, endDate, fase8ReportPath)
        .then(report => {
            // Guardar reporte JSON
            const reportDir = join(__dirname, '../../../../docs/AUDITORIA/reportes');
            mkdirSync(reportDir, { recursive: true });

            const reportPath = join(reportDir, `fase9-puntos-negros-${new Date().toISOString().split('T')[0]}.json`);
            writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf-8');

            logger.info(`✅ Reporte guardado en: ${reportPath}`);

            // Mostrar resumen
            console.log('\n📊 RESUMEN FASE 9 - PUNTOS NEGROS:');
            console.log(`⚠️ NOTA: Dataset pequeño (9 eventos con GPS), análisis orientado a validar la tubería`);
            console.log(`Total eventos utilizados: ${report.summary.totalEventsUsed}`);
            console.log(`Total clusters generados: ${report.summary.totalClusters}`);
            console.log(`Clusters con ≥2 eventos: ${report.summary.clustersWithMultipleEvents}`);
            console.log(`Clusters relevantes (≥3 eventos o ≥1 grave): ${report.summary.relevantClusters}`);
            console.log(`Método de agrupación: ${report.summary.method} (${report.summary.toleranceMeters} m)`);

            // Clusters relevantes
            const relevantClusters = report.clusters.filter(c => c.relevante);
            if (relevantClusters.length > 0) {
                console.log(`\n✅ Clusters relevantes:`);
                relevantClusters.forEach((c, i) => {
                    console.log(`${i + 1}. ${c.clusterId}: ${c.eventosTotales} eventos (${c.eventosBySeverity.GRAVE} graves, ${c.eventosBySeverity.MODERADA} moderadas, ${c.eventosBySeverity.LEVE} leves)`);
                });
            } else {
                console.log(`\n⚠️ No hay clusters relevantes (dataset pequeño)`);
            }

            process.exit(0);
        })
        .catch(error => {
            logger.error('❌ Error en auditoría FASE 9:', error);
            process.exit(1);
        })
        .finally(() => {
            prisma.$disconnect();
        });
}

export { auditFase9PuntosNegros };
export type { HotspotReport };

