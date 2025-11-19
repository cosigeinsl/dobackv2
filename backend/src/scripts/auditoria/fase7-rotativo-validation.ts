/**
 * 🔍 FASE 7 - AUDITORÍA DE ROTATIVO
 * 
 * ⚠️ REGLAS OBLIGATORIAS:
 * 1. NO usar segmentos como fuente de verdad (están rotos según FASE 2)
 * 2. Usar mediciones crudas de rotativo + GPS reconstruido (FASE 6)
 * 3. rotativoTotalSeg = tiempo total con rotativo ON
 * 4. rotativoConduccionSeg = rotativo ON + movimiento real (velocidad > 0, intervalo ≤ 60s, no rebotes)
 * 5. rotativoParadoSeg = rotativo ON + velocidad = 0
 * 6. Usar tiempoConduccionReconstruido de FASE 6, NO tiempos de segmentos
 * 7. Detectar casos especiales (rotativo ON sin movimiento largo, etc.)
 * 8. Resultado es diagnóstico, no oficial
 * 
 * IMPORTANTE: Esta auditoría reconstruye rotativo desde datos crudos, NO usa segmentos rotos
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

interface RotativoReport {
    summary: {
        totalChecked: number;
        totalRotativoSeg: number;
        totalRotativoConduccionSeg: number;
        totalRotativoParadoSeg: number;
        averagePctRotativoConduccion: number | null;
        averagePctRotativoParado: number | null;
        sessionsChecked: string[];
    };
    sessions: Array<{
        sessionId: string;
        sessionNumber: number;
        vehicleIdentifier: string;
        startTime: Date;
        endTime: Date;
        rotativoTotalSeg: number;
        rotativoConduccionSeg: number;
        rotativoParadoSeg: number;
        pctRotativoConduccion: number | null; // sobre tiempoConduccionReconstruido
        pctRotativoParadoSobreTotal: number | null; // sobre (rotativoConduccionSeg + rotativoParadoSeg)
        tiempoConduccionReconstruido: number; // de FASE 6
        diagnostics: {
            rotativoOnSinMovimientoLargo: Array<{
                start: Date;
                end: Date;
                durationSeconds: number;
            }>;
            rotativoConduccionBajo: boolean; // pctRotativoConduccion < 80%
            rotativoSinDatos: boolean; // sin mediciones pero con conducción > 0
        };
    }>;
    patterns: {
        byVehicle: Record<string, {
            totalRotativoSeg: number;
            totalRotativoConduccionSeg: number;
            totalRotativoParadoSeg: number;
            averagePctRotativoConduccion: number | null;
            sessions: number;
        }>;
        extremeSessions: Array<{
            sessionId: string;
            sessionNumber: number;
            vehicleIdentifier: string;
            reason: string;
            value: number;
        }>;
    };
    metadata: {
        fechaEjecucion: string;
        version: string;
        ambito: string;
        notaImportante: string;
        fase6ReportPath: string;
    };
}

// ============================================================================
// FILTROS DE FASE 1 Y FASE 4 (OBLIGATORIOS)
// ============================================================================

const MADRID_BOUNDS = {
    latMin: 40.15,
    latMax: 40.80,
    lonMin: -4.10,
    lonMax: -3.30
};

const MAX_JUMP_KM = 10;
const MAX_SPEED_KMH = 160; // Rebotes GPS
const MIN_SATELLITES = 4;
const MAX_INTERVAL_SECONDS = 600; // 10 minutos
const MIN_INTERVAL_FOR_SPEED = 60; // segundos

function isInMadrid(lat: number, lon: number): boolean {
    return lat >= MADRID_BOUNDS.latMin && lat <= MADRID_BOUNDS.latMax &&
           lon >= MADRID_BOUNDS.lonMin && lon <= MADRID_BOUNDS.lonMax;
}

function isValidCoordinates(lat: number, lon: number): boolean {
    return lat !== 0 && lon !== 0 && 
           !isNaN(lat) && !isNaN(lon) &&
           isFinite(lat) && isFinite(lon);
}

/**
 * Filtra puntos GPS válidos (mismos criterios FASE 4)
 */
function getValidGPSPoints(
    gpsPoints: Array<{
        timestamp: Date;
        latitude: number;
        longitude: number;
        speed: number | null;
        satellites: number | null;
    }>
): Array<{
    timestamp: Date;
    speed: number | null;
    valid: boolean;
}> {
    const filtered: Array<{
        timestamp: Date;
        speed: number | null;
        valid: boolean;
    }> = [];

    let ultimoPuntoValido: typeof gpsPoints[0] | null = null;

    for (let i = 0; i < gpsPoints.length; i++) {
        const punto = gpsPoints[i];

        // Validar coordenadas básicas
        if (!isValidCoordinates(punto.latitude, punto.longitude)) {
            continue;
        }

        // Validar satélites (si existe medición)
        if (punto.satellites !== null && punto.satellites !== undefined) {
            if (punto.satellites < MIN_SATELLITES) {
                continue;
            }
        }

        // Validar filtro geográfico (Madrid)
        if (!isInMadrid(punto.latitude, punto.longitude)) {
            continue;
        }

        // Validar intervalo temporal (si hay punto anterior)
        if (ultimoPuntoValido) {
            const intervalo = (punto.timestamp.getTime() - ultimoPuntoValido.timestamp.getTime()) / 1000;
            
            if (intervalo > MAX_INTERVAL_SECONDS) {
                continue;
            }

            // Validar salto GPS
            const R = 6371; // km
            const dLat = (punto.latitude - ultimoPuntoValido.latitude) * Math.PI / 180;
            const dLon = (punto.longitude - ultimoPuntoValido.longitude) * Math.PI / 180;
            const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                Math.cos(ultimoPuntoValido.latitude * Math.PI / 180) * Math.cos(punto.latitude * Math.PI / 180) *
                Math.sin(dLon / 2) * Math.sin(dLon / 2);
            const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
            const distancia = R * c; // km

            if (distancia > MAX_JUMP_KM) {
                continue;
            }

            // Validar rebote GPS (velocidad > 160 km/h)
            if (punto.speed !== null && punto.speed !== undefined) {
                const velocidadKmh = punto.speed * 3.6; // m/s → km/h
                if (velocidadKmh > MAX_SPEED_KMH) {
                    continue;
                }
            }
        }

        // Punto válido
        filtered.push({
            timestamp: punto.timestamp,
            speed: punto.speed,
            valid: true
        });
        ultimoPuntoValido = punto;
    }

    return filtered;
}

// ============================================================================
// RECONSTRUCCIÓN DE ROTATIVO DESDE DATOS CRUDOS
// ============================================================================

/**
 * Reconstruye rotativo desde mediciones crudas + GPS válido
 */
function reconstructRotativo(
    rotativoMeasurements: Array<{ timestamp: Date; state: string }>,
    validGPSPoints: Array<{ timestamp: Date; speed: number | null }>
): {
    rotativoTotalSeg: number;
    rotativoConduccionSeg: number;
    rotativoParadoSeg: number;
    rotativoOnSinMovimientoLargo: Array<{ start: Date; end: Date; durationSeconds: number }>;
} {
    let rotativoTotalSeg = 0;
    let rotativoConduccionSeg = 0;
    let rotativoParadoSeg = 0;
    const rotativoOnSinMovimientoLargo: Array<{ start: Date; end: Date; durationSeconds: number }> = [];

    // Ordenar mediciones de rotativo por timestamp
    const sortedRotativo = [...rotativoMeasurements].sort((a, b) => 
        a.timestamp.getTime() - b.timestamp.getTime()
    );

    // Ordenar GPS válido por timestamp
    const sortedGPS = [...validGPSPoints].sort((a, b) => 
        a.timestamp.getTime() - b.timestamp.getTime()
    );

    // Agrupar períodos continuos de rotativo ON
    let periodoStart: Date | null = null;
    let ultimoTimestamp: Date | null = null;
    let rotativoState: string | null = null;

    for (let i = 0; i < sortedRotativo.length; i++) {
        const rotativo = sortedRotativo[i];
        const isOn = rotativo.state === '1' || rotativo.state === '2' || rotativo.state === '5';

        if (isOn) {
            if (periodoStart === null) {
                periodoStart = rotativo.timestamp;
                rotativoState = rotativo.state;
            }
            ultimoTimestamp = rotativo.timestamp;
        } else {
            // Rotativo OFF - cerrar período si existe
            if (periodoStart && ultimoTimestamp) {
                const duracion = (ultimoTimestamp.getTime() - periodoStart.getTime()) / 1000;
                rotativoTotalSeg += duracion;

                // Determinar si está conduciendo o parado
                const gpsEnPeriodo = sortedGPS.filter(g =>
                    g.timestamp >= periodoStart! && g.timestamp <= ultimoTimestamp
                );

                if (gpsEnPeriodo.length === 0) {
                    // Sin GPS en el período → considerar parado
                    rotativoParadoSeg += duracion;
                } else {
                    // Verificar movimiento real
                    let tieneMovimiento = false;
                    let velocidadMax = 0;

                    for (let j = 1; j < gpsEnPeriodo.length; j++) {
                        const p1 = gpsEnPeriodo[j - 1];
                        const p2 = gpsEnPeriodo[j];

                        const interval = (p2.timestamp.getTime() - p1.timestamp.getTime()) / 1000;
                        if (interval > MIN_INTERVAL_FOR_SPEED) {
                            continue; // Intervalo > 60s → no calcular velocidad puntual
                        }

                        const speed = p2.speed !== null && p2.speed !== undefined ? p2.speed * 3.6 : 0; // km/h
                        if (speed > 0) {
                            tieneMovimiento = true;
                            velocidadMax = Math.max(velocidadMax, speed);
                        }
                    }

                    if (tieneMovimiento && velocidadMax > 0) {
                        rotativoConduccionSeg += duracion;
                    } else {
                        rotativoParadoSeg += duracion;

                        // Detectar rotativo ON sin movimiento largo (> 3 horas)
                        if (duracion > 10800) { // 3 horas = 10800 segundos
                            rotativoOnSinMovimientoLargo.push({
                                start: periodoStart,
                                end: ultimoTimestamp,
                                durationSeconds: duracion
                            });
                        }
                    }
                }

                periodoStart = null;
                ultimoTimestamp = null;
                rotativoState = null;
            }
        }
    }

    // Cerrar último período si existe
    if (periodoStart && ultimoTimestamp) {
        const duracion = (ultimoTimestamp.getTime() - periodoStart.getTime()) / 1000;
        rotativoTotalSeg += duracion;

        const gpsEnPeriodo = sortedGPS.filter(g =>
            g.timestamp >= periodoStart! && g.timestamp <= ultimoTimestamp
        );

        if (gpsEnPeriodo.length === 0) {
            rotativoParadoSeg += duracion;
        } else {
            let tieneMovimiento = false;
            let velocidadMax = 0;

            for (let j = 1; j < gpsEnPeriodo.length; j++) {
                const p1 = gpsEnPeriodo[j - 1];
                const p2 = gpsEnPeriodo[j];

                const interval = (p2.timestamp.getTime() - p1.timestamp.getTime()) / 1000;
                if (interval > MIN_INTERVAL_FOR_SPEED) {
                    continue;
                }

                const speed = p2.speed !== null && p2.speed !== undefined ? p2.speed * 3.6 : 0;
                if (speed > 0) {
                    tieneMovimiento = true;
                    velocidadMax = Math.max(velocidadMax, speed);
                }
            }

            if (tieneMovimiento && velocidadMax > 0) {
                rotativoConduccionSeg += duracion;
            } else {
                rotativoParadoSeg += duracion;

                if (duracion > 10800) {
                    rotativoOnSinMovimientoLargo.push({
                        start: periodoStart,
                        end: ultimoTimestamp,
                        durationSeconds: duracion
                    });
                }
            }
        }
    }

    return {
        rotativoTotalSeg,
        rotativoConduccionSeg,
        rotativoParadoSeg,
        rotativoOnSinMovimientoLargo
    };
}

// ============================================================================
// FUNCIÓN PRINCIPAL DE AUDITORÍA
// ============================================================================

async function auditFase7Rotativo(
    vehicleIdentifiers: string[],
    startDate: Date,
    endDate: Date,
    fase6ReportPath?: string
): Promise<RotativoReport> {
    logger.info('🔍 Iniciando FASE 7 - Auditoría de Rotativo', {
        vehiculos: vehicleIdentifiers,
        periodo: `${startDate.toISOString().split('T')[0]} a ${endDate.toISOString().split('T')[0]}`,
        nota: '⚠️ Esta auditoría reconstruye rotativo desde datos crudos, NO usa segmentos'
    });

    // Cargar reporte de FASE 6 (para obtener tiempos reconstruidos)
    let fase6Data: any = null;
    if (fase6ReportPath) {
        try {
            const fase6Content = readFileSync(fase6ReportPath, 'utf-8');
            fase6Data = JSON.parse(fase6Content);
            logger.info(`✅ Reporte FASE 6 cargado: ${fase6ReportPath}`);
        } catch (error: any) {
            logger.warn(`⚠️ No se pudo cargar reporte FASE 6: ${error.message}`);
        }
    }

    // Si no hay reporte FASE 6, buscar el más reciente
    if (!fase6Data) {
        try {
            const fs = await import('fs');
            const reportDir = join(__dirname, '../../../../docs/AUDITORIA/reportes');
            const files = fs.readdirSync(reportDir);
            const fase6Files = files.filter(f => f.startsWith('fase6-tiempos-') && f.endsWith('.json'));
            if (fase6Files.length > 0) {
                fase6Files.sort().reverse();
                const latestFase6 = join(reportDir, fase6Files[0]);
                const fase6Content = readFileSync(latestFase6, 'utf-8');
                fase6Data = JSON.parse(fase6Content);
                logger.info(`✅ Reporte FASE 6 más reciente cargado: ${fase6Files[0]}`);
            }
        } catch (error: any) {
            logger.warn(`⚠️ No se encontró reporte FASE 6: ${error.message}`);
        }
    }

    const report: RotativoReport = {
        summary: {
            totalChecked: 0,
            totalRotativoSeg: 0,
            totalRotativoConduccionSeg: 0,
            totalRotativoParadoSeg: 0,
            averagePctRotativoConduccion: null,
            averagePctRotativoParado: null,
            sessionsChecked: []
        },
        sessions: [],
        patterns: {
            byVehicle: {},
            extremeSessions: []
        },
        metadata: {
            fechaEjecucion: new Date().toISOString(),
            version: '2.1',
            ambito: `vehiculos: ${vehicleIdentifiers.join(',')} | periodo: ${startDate.toISOString().split('T')[0]} a ${endDate.toISOString().split('T')[0]}`,
            notaImportante: '⚠️ Esta auditoría reconstruye rotativo desde datos crudos (mediciones rotativo + GPS válido), NO usa segmentos (están rotos según FASE 2). Resultado es diagnóstico, no oficial.',
            fase6ReportPath: fase6ReportPath || 'auto-detectado'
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

    // Obtener sesiones en el período
    const sessions = await prisma.session.findMany({
        where: {
            vehicleId: { in: vehicles.map(v => v.id) },
            startTime: { gte: startDate, lte: endDate }
        },
        select: {
            id: true,
            sessionNumber: true,
            startTime: true,
            endTime: true,
            Vehicle: {
                select: { identifier: true, name: true }
            }
        },
        orderBy: { startTime: 'asc' }
    });

    logger.info(`✅ Encontradas ${sessions.length} sesiones en el período`);

    report.summary.sessionsChecked = sessions.map(s => s.id);
    report.summary.totalChecked = sessions.length;

    // Validar cada sesión
    for (const session of sessions) {
        logger.info(`🔍 Reconstruyendo rotativo de sesión ${session.sessionNumber} (${session.Vehicle.identifier})`);

        try {
            // 1. Obtener mediciones crudas de rotativo
            const rotativoMeasurements = await prisma.rotativoMeasurement.findMany({
                where: { sessionId: session.id },
                orderBy: { timestamp: 'asc' },
                select: {
                    timestamp: true,
                    state: true
                }
            });

            // 2. Obtener GPS válido (mismos filtros FASE 4)
            const gpsPoints = await prisma.gpsMeasurement.findMany({
                where: { sessionId: session.id },
                orderBy: { timestamp: 'asc' },
                select: {
                    timestamp: true,
                    latitude: true,
                    longitude: true,
                    speed: true,
                    satellites: true
                }
            });

            const validGPSPoints = getValidGPSPoints(gpsPoints);

            // 3. Reconstruir rotativo desde datos crudos
            const reconstructed = reconstructRotativo(rotativoMeasurements, validGPSPoints);

            // 4. Obtener tiempo de conducción reconstruido de FASE 6
            let tiempoConduccionReconstruido = 0;
            if (fase6Data) {
                const fase6Session = fase6Data.sessions?.find((s: any) => s.sessionId === session.id);
                if (fase6Session) {
                    tiempoConduccionReconstruido = fase6Session.timesReconstructed?.drivingTimeSeconds || 0;
                }
            }

            // 5. Calcular porcentajes
            const pctRotativoConduccion = tiempoConduccionReconstruido > 0
                ? (reconstructed.rotativoConduccionSeg / tiempoConduccionReconstruido) * 100
                : null;

            const totalRotativo = reconstructed.rotativoConduccionSeg + reconstructed.rotativoParadoSeg;
            const pctRotativoParadoSobreTotal = totalRotativo > 0
                ? (reconstructed.rotativoParadoSeg / totalRotativo) * 100
                : null;

            // 6. Detectar problemas
            const diagnostics = {
                rotativoOnSinMovimientoLargo: reconstructed.rotativoOnSinMovimientoLargo,
                rotativoConduccionBajo: pctRotativoConduccion !== null && pctRotativoConduccion < 80,
                rotativoSinDatos: rotativoMeasurements.length === 0 && tiempoConduccionReconstruido > 0
            };

            // Agregar a sesiones extremas si aplica
            if (pctRotativoConduccion !== null && pctRotativoConduccion < 50) {
                report.patterns.extremeSessions.push({
                    sessionId: session.id,
                    sessionNumber: session.sessionNumber,
                    vehicleIdentifier: session.Vehicle.identifier,
                    reason: 'ROTATIVO_CONDUCCION_BAJO',
                    value: pctRotativoConduccion
                });
            }

            if (diagnostics.rotativoSinDatos) {
                report.patterns.extremeSessions.push({
                    sessionId: session.id,
                    sessionNumber: session.sessionNumber,
                    vehicleIdentifier: session.Vehicle.identifier,
                    reason: 'ROTATIVO_SIN_DATOS',
                    value: tiempoConduccionReconstruido
                });
            }

            // Agregar sesión al reporte
            const sessionReport = {
                sessionId: session.id,
                sessionNumber: session.sessionNumber,
                vehicleIdentifier: session.Vehicle.identifier,
                startTime: session.startTime,
                endTime: session.endTime,
                rotativoTotalSeg: reconstructed.rotativoTotalSeg,
                rotativoConduccionSeg: reconstructed.rotativoConduccionSeg,
                rotativoParadoSeg: reconstructed.rotativoParadoSeg,
                pctRotativoConduccion,
                pctRotativoParadoSobreTotal,
                tiempoConduccionReconstruido,
                diagnostics
            };

            report.sessions.push(sessionReport);

            // Actualizar resumen
            report.summary.totalRotativoSeg += reconstructed.rotativoTotalSeg;
            report.summary.totalRotativoConduccionSeg += reconstructed.rotativoConduccionSeg;
            report.summary.totalRotativoParadoSeg += reconstructed.rotativoParadoSeg;

            // Actualizar patrones por vehículo
            if (!report.patterns.byVehicle[session.Vehicle.identifier]) {
                report.patterns.byVehicle[session.Vehicle.identifier] = {
                    totalRotativoSeg: 0,
                    totalRotativoConduccionSeg: 0,
                    totalRotativoParadoSeg: 0,
                    averagePctRotativoConduccion: null,
                    sessions: 0
                };
            }
            report.patterns.byVehicle[session.Vehicle.identifier].totalRotativoSeg += reconstructed.rotativoTotalSeg;
            report.patterns.byVehicle[session.Vehicle.identifier].totalRotativoConduccionSeg += reconstructed.rotativoConduccionSeg;
            report.patterns.byVehicle[session.Vehicle.identifier].totalRotativoParadoSeg += reconstructed.rotativoParadoSeg;
            report.patterns.byVehicle[session.Vehicle.identifier].sessions++;

        } catch (error: any) {
            logger.error(`❌ Error reconstruyendo rotativo de sesión ${session.id}:`, error);
        }
    }

    // Calcular promedios globales
    const totalTiempoConduccion = report.sessions.reduce((sum, s) => sum + s.tiempoConduccionReconstruido, 0);
    if (totalTiempoConduccion > 0) {
        report.summary.averagePctRotativoConduccion = (report.summary.totalRotativoConduccionSeg / totalTiempoConduccion) * 100;
    }

    const totalRotativo = report.summary.totalRotativoConduccionSeg + report.summary.totalRotativoParadoSeg;
    if (totalRotativo > 0) {
        report.summary.averagePctRotativoParado = (report.summary.totalRotativoParadoSeg / totalRotativo) * 100;
    }

    // Calcular promedios por vehículo
    for (const vehicleId in report.patterns.byVehicle) {
        const vehicle = report.patterns.byVehicle[vehicleId];
        const totalTiempoConduccionVehicle = report.sessions
            .filter(s => s.vehicleIdentifier === vehicleId)
            .reduce((sum, s) => sum + s.tiempoConduccionReconstruido, 0);
        
        if (totalTiempoConduccionVehicle > 0) {
            vehicle.averagePctRotativoConduccion = (vehicle.totalRotativoConduccionSeg / totalTiempoConduccionVehicle) * 100;
        }
    }

    logger.info('✅ FASE 7 completada', {
        totalChecked: report.summary.totalChecked,
        totalRotativoSeg: (report.summary.totalRotativoSeg / 3600).toFixed(2) + ' horas',
        totalRotativoConduccionSeg: (report.summary.totalRotativoConduccionSeg / 3600).toFixed(2) + ' horas',
        averagePctRotativoConduccion: report.summary.averagePctRotativoConduccion?.toFixed(2) + '%' || 'null'
    });

    return report;
}

// Ejecutar si se llama directamente
const isMainModule = import.meta.url === `file://${process.argv[1]}` ||
    import.meta.url.endsWith(process.argv[1]?.replace(/\\/g, '/') || '') ||
    process.argv[1]?.includes('fase7-rotativo-validation');

if (isMainModule || process.argv.length > 2) {
    const vehicleIdentifiers = process.argv[2]?.split(',') || ['DOBACK023', 'DOBACK027', 'DOBACK028'];
    const startDateStr = process.argv[3] || '2025-10-01';
    const endDateStr = process.argv[4] || '2025-10-31';
    const fase6ReportPath = process.argv[5];

    const startDate = new Date(startDateStr);
    const endDate = new Date(endDateStr);
    endDate.setHours(23, 59, 59, 999);

    auditFase7Rotativo(vehicleIdentifiers, startDate, endDate, fase6ReportPath)
        .then(report => {
            // Guardar reporte JSON
            const reportDir = join(__dirname, '../../../../docs/AUDITORIA/reportes');
            mkdirSync(reportDir, { recursive: true });

            const reportPath = join(reportDir, `fase7-rotativo-${new Date().toISOString().split('T')[0]}.json`);
            writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf-8');

            logger.info(`✅ Reporte guardado en: ${reportPath}`);

            // Mostrar resumen
            console.log('\n📊 RESUMEN FASE 7 - ROTATIVO:');
            console.log(`⚠️ NOTA: Esta auditoría reconstruye rotativo desde datos crudos, NO usa segmentos`);
            console.log(`Total sesiones validadas: ${report.summary.totalChecked}`);
            console.log(`Tiempo rotativo total: ${(report.summary.totalRotativoSeg / 3600).toFixed(2)} horas`);
            console.log(`Tiempo rotativo conducción: ${(report.summary.totalRotativoConduccionSeg / 3600).toFixed(2)} horas`);
            console.log(`Tiempo rotativo parado: ${(report.summary.totalRotativoParadoSeg / 3600).toFixed(2)} horas`);
            console.log(`% Rotativo conducción (promedio): ${report.summary.averagePctRotativoConduccion?.toFixed(2) || 'null'}%`);
            console.log(`% Rotativo parado (promedio): ${report.summary.averagePctRotativoParado?.toFixed(2) || 'null'}%`);

            // Sesiones extremas
            if (report.patterns.extremeSessions.length > 0) {
                console.log(`\n⚠️ Sesiones extremas: ${report.patterns.extremeSessions.length}`);
                report.patterns.extremeSessions.slice(0, 10).forEach((s, i) => {
                    console.log(`${i + 1}. Sesión ${s.sessionNumber} (${s.vehicleIdentifier}): ${s.reason} - ${s.value.toFixed(2)}`);
                });
            }

            process.exit(0);
        })
        .catch(error => {
            logger.error('❌ Error en auditoría FASE 7:', error);
            process.exit(1);
        })
        .finally(() => {
            prisma.$disconnect();
        });
}

export { auditFase7Rotativo };
export type { RotativoReport };

