/**
 * 🔍 FASE 3 - AUDITORÍA DE EVENTOS DE ESTABILIDAD
 * 
 * Valida eventos de estabilidad:
 * - SI válido (no NaN, null, undefined, fuera de rango [0,1])
 * - Densidad mínima de SI (100 muestras o 5 minutos)
 * - Eventos imposibles (en segmentos clave 3 con velocidad, sin velocidad GPS, etc.)
 * 
 * IMPORTANTE: Esta auditoría se realiza sobre segmentos con fallos conocidos (FASE 2)
 * - Clave 3 mal clasificada (~580 casos)
 * - Tiempo muerto (129 sesiones)
 * - Micro segmentos clave 2 inválidos (13 casos)
 * 
 * Formato de salida: JSON según especificación del plan 2.1
 */

import { PrismaClient } from '@prisma/client';
import { mkdirSync, writeFileSync } from 'fs';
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

interface ValidationReport {
    summary: {
        totalChecked: number;
        valid: number;
        errors: number;
        warnings: number;
        sessionsChecked: string[];
    };
    errors: Array<{
        fase: string;
        tipo: string;
        descripcion: string;
        severidad: 'ERROR' | 'WARNING';
        sessionId?: string;
        eventId?: string;
        timestamp?: string;
        valorAnterior?: any;
        valorNuevo?: any;
    }>;
    warnings: Array<{
        fase: string;
        tipo: string;
        descripcion: string;
        sessionId?: string;
        eventId?: string;
        timestamp?: string;
    }>;
    metadata: {
        fechaEjecucion: string;
        version: string;
        ambito: string;
        notaImportante: string; // Advertencia sobre segmentos con fallos
    };
}

const Severity = {
    ERROR: 'ERROR',
    WARNING: 'WARNING'
} as const;

type SeverityType = typeof Severity[keyof typeof Severity];

function classifyIssue(tipo: string): SeverityType {
    if (tipo.includes('SI_NAN') ||
        tipo.includes('SI_NULL') ||
        tipo.includes('SI_UNDEFINED') ||
        tipo.includes('SI_FUERA_RANGO') ||
        tipo.includes('DENSIDAD_INSUFICIENTE') ||
        tipo.includes('EVENTO_SIN_VELOCIDAD')) {
        return Severity.ERROR;
    }
    // EVENTO_SIN_COORDENADAS y EVENTO_EN_CLAVE_3_CON_VELOCIDAD son WARNING (diagnósticos)
    return Severity.WARNING;
}

/**
 * Valida SI en eventos de estabilidad
 */
function validateSI(
    event: {
        si?: number | null | undefined;
        details?: { si?: number | null | undefined } | null;
    }
): {
    valido: boolean;
    siValido: number | null;
    errores: string[];
} {
    const errores: string[] = [];
    let siValido: number | null = null;

    // Intentar obtener SI desde event.si o event.details.si
    const rawSi = event.si ?? event.details?.si;

    if (rawSi === null || rawSi === undefined) {
        errores.push('SI es null o undefined');
    } else if (typeof rawSi !== 'number') {
        errores.push(`SI no es número: ${typeof rawSi}`);
    } else if (Number.isNaN(rawSi)) {
        errores.push('SI es NaN');
    } else if (!Number.isFinite(rawSi)) {
        errores.push('SI no es finito');
    } else if (rawSi < 0 || rawSi > 1) {
        errores.push(`SI fuera de rango [0,1]: ${rawSi}`);
    } else {
        siValido = rawSi;
    }

    return {
        valido: errores.length === 0,
        siValido,
        errores
    };
}

/**
 * Valida densidad mínima de SI
 */
function validateSIDensity(
    measurements: Array<{ timestamp: Date; si: number | null }>
): {
    valida: boolean;
    muestras: number;
    duracionMinutos: number;
    razon: string | null;
} {
    const muestrasValidas = measurements.filter(m =>
        m.si !== null && m.si !== undefined && !Number.isNaN(m.si) && m.si >= 0 && m.si <= 1
    ).length;

    if (measurements.length === 0) {
        return {
            valida: false,
            muestras: 0,
            duracionMinutos: 0,
            razon: 'Sin mediciones de estabilidad'
        };
    }

    const duracionMs = measurements[measurements.length - 1].timestamp.getTime() -
        measurements[0].timestamp.getTime();
    const duracionMinutos = duracionMs / 60000;

    // Validar: mínimo 100 muestras O mínimo 5 minutos
    if (muestrasValidas >= 100) {
        return {
            valida: true,
            muestras: muestrasValidas,
            duracionMinutos,
            razon: null
        };
    }

    if (duracionMinutos >= 5) {
        return {
            valida: true,
            muestras: muestrasValidas,
            duracionMinutos,
            razon: null
        };
    }

    return {
        valida: false,
        muestras: muestrasValidas,
        duracionMinutos,
        razon: `Densidad insuficiente: ${muestrasValidas} muestras en ${duracionMinutos.toFixed(1)} minutos (mínimo: 100 muestras o 5 minutos)`
    };
}

/**
 * Detecta eventos imposibles según hallazgos de FASE 2
 */
async function detectImpossibleEvents(
    event: {
        id: string;
        timestamp: Date;
        session_id: string;
        lat?: number | null;
        lon?: number | null;
    },
    gpsData: Array<{ timestamp: Date; speed: number | null }>,
    segments: Array<{ clave: number; startTime: Date; endTime: Date }>
): Promise<Array<{ tipo: string; descripcion: string }>> {
    const problemas: Array<{ tipo: string; descripcion: string }> = [];

    // 1. Evento sin velocidad GPS asociada
    const gpsCercano = gpsData.find(g => {
        const diff = Math.abs(g.timestamp.getTime() - event.timestamp.getTime());
        return diff <= 10000; // 10 segundos
    });

    if (!gpsCercano || gpsCercano.speed === null || gpsCercano.speed === 0) {
        problemas.push({
            tipo: 'EVENTO_SIN_VELOCIDAD',
            descripcion: 'Evento de estabilidad sin velocidad GPS asociada (dentro de 10 segundos)'
        });
    }

    // 2. Evento en segmento clave 3 con velocidad (según hallazgos FASE 2)
    const segmentoEnEvento = segments.find(s =>
        event.timestamp >= s.startTime && event.timestamp <= s.endTime
    );

    if (segmentoEnEvento && segmentoEnEvento.clave === 3) {
        // Verificar si hay velocidad en el segmento
        const gpsEnSegmento = gpsData.filter(g =>
            g.timestamp >= segmentoEnEvento.startTime && g.timestamp <= segmentoEnEvento.endTime
        );
        const velocidades = gpsEnSegmento.map(g => g.speed ? g.speed * 3.6 : 0); // m/s → km/h
        const velocidadMax = Math.max(...velocidades, 0);

        if (velocidadMax > 5) {
            problemas.push({
                tipo: 'EVENTO_EN_CLAVE_3_CON_VELOCIDAD',
                descripcion: `Evento en segmento clave 3 (Emergencia parado) con velocidad ${velocidadMax.toFixed(1)} km/h - posible segmento mal clasificado (hallazgo FASE 2)`
            });
        }
    }

    // 3. Evento sin coordenadas GPS válidas
    if (!event.lat || !event.lon || event.lat === 0 || event.lon === 0) {
        problemas.push({
            tipo: 'EVENTO_SIN_COORDENADAS',
            descripcion: 'Evento sin coordenadas GPS válidas'
        });
    }

    return problemas;
}

/**
 * Función principal de auditoría FASE 3
 */
async function auditFase3Eventos(
    vehicleIdentifiers: string[],
    startDate: Date,
    endDate: Date
): Promise<ValidationReport> {
    logger.info('🔍 Iniciando FASE 3 - Auditoría de Eventos de Estabilidad', {
        vehiculos: vehicleIdentifiers,
        periodo: `${startDate.toISOString().split('T')[0]} a ${endDate.toISOString().split('T')[0]}`,
        nota: '⚠️ Esta auditoría se realiza sobre segmentos con fallos conocidos (FASE 2)'
    });

    const report: ValidationReport = {
        summary: {
            totalChecked: 0,
            valid: 0,
            errors: 0,
            warnings: 0,
            sessionsChecked: []
        },
        errors: [],
        warnings: [],
        metadata: {
            fechaEjecucion: new Date().toISOString(),
            version: '2.1',
            ambito: `vehiculos: ${vehicleIdentifiers.join(',')} | periodo: ${startDate.toISOString().split('T')[0]} a ${endDate.toISOString().split('T')[0]}`,
            notaImportante: '⚠️ Esta auditoría se realiza sobre segmentos con fallos conocidos de FASE 2: ~580 segmentos clave 3 mal clasificados, 129 sesiones con tiempo muerto, 13 micro segmentos clave 2 inválidos. Los resultados son diagnósticos, no definitivos.'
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
        logger.info(`🔍 Validando eventos de sesión ${session.sessionNumber} (${session.Vehicle.identifier})`);

        try {
            // 1. Validar densidad mínima de SI
            const stabilityMeasurements = await prisma.stabilityMeasurement.findMany({
                where: { sessionId: session.id },
                orderBy: { timestamp: 'asc' },
                select: {
                    timestamp: true,
                    si: true
                }
            });

            if (stabilityMeasurements.length > 0) {
                const densidad = validateSIDensity(stabilityMeasurements);

                if (!densidad.valida) {
                    report.errors.push({
                        fase: 'FASE 3 - Eventos',
                        tipo: 'DENSIDAD_INSUFICIENTE',
                        descripcion: densidad.razon || 'Densidad de SI insuficiente',
                        severidad: classifyIssue('DENSIDAD_INSUFICIENTE'),
                        sessionId: session.id
                    });
                    // Continuar validando eventos aunque la densidad sea insuficiente
                }
            }

            // 2. Obtener eventos de estabilidad
            // Nota: SI está en details (JSON), no como campo directo
            const eventos = await prisma.stability_events.findMany({
                where: { session_id: session.id },
                orderBy: { timestamp: 'asc' },
                select: {
                    id: true,
                    timestamp: true,
                    details: true,
                    lat: true,
                    lon: true,
                    severity: true
                }
            });

            // 3. Obtener GPS para validar eventos imposibles
            const gpsMeasurements = await prisma.gpsMeasurement.findMany({
                where: { sessionId: session.id },
                orderBy: { timestamp: 'asc' },
                select: {
                    timestamp: true,
                    speed: true
                }
            });

            // 4. Obtener segmentos (con fallos conocidos de FASE 2)
            const segmentos = await prisma.operational_state_segments.findMany({
                where: { sessionId: session.id },
                orderBy: { startTime: 'asc' },
                select: {
                    clave: true,
                    startTime: true,
                    endTime: true
                }
            });

            // 5. Validar cada evento
            for (const evento of eventos) {
                // Validar SI (está en details, no como campo directo)
                const siValidation = validateSI({
                    si: undefined, // No existe como campo directo
                    details: evento.details as { si?: number } | null
                });

                if (!siValidation.valido) {
                    for (const error of siValidation.errores) {
                        report.errors.push({
                            fase: 'FASE 3 - Eventos',
                            tipo: `SI_${error.toUpperCase().replace(/\s+/g, '_')}`,
                            descripcion: `Evento con SI inválido: ${error}`,
                            severidad: classifyIssue('SI_INVALIDO'),
                            sessionId: session.id,
                            eventId: evento.id,
                            timestamp: evento.timestamp.toISOString()
                        });
                    }
                    continue; // Saltar evento con SI inválido
                }

                // Detectar eventos imposibles
                const eventosImposibles = await detectImpossibleEvents(
                    {
                        id: evento.id,
                        timestamp: evento.timestamp,
                        session_id: session.id,
                        lat: evento.lat,
                        lon: evento.lon
                    },
                    gpsMeasurements,
                    segmentos
                );

                for (const problema of eventosImposibles) {
                    const severidad = classifyIssue(problema.tipo);

                    if (severidad === Severity.ERROR) {
                        report.errors.push({
                            fase: 'FASE 3 - Eventos',
                            tipo: problema.tipo,
                            descripcion: problema.descripcion,
                            severidad: Severity.ERROR,
                            sessionId: session.id,
                            eventId: evento.id,
                            timestamp: evento.timestamp.toISOString()
                        });
                    } else {
                        report.warnings.push({
                            fase: 'FASE 3 - Eventos',
                            tipo: problema.tipo,
                            descripcion: problema.descripcion,
                            sessionId: session.id,
                            eventId: evento.id,
                            timestamp: evento.timestamp.toISOString()
                        });
                    }
                }

                report.summary.valid++;
            }

        } catch (error: any) {
            logger.error(`❌ Error validando sesión ${session.id}:`, error);
            report.errors.push({
                fase: 'FASE 3 - Eventos',
                tipo: 'ERROR_VALIDACION',
                descripcion: `Error al validar sesión: ${error.message}`,
                severidad: Severity.ERROR,
                sessionId: session.id
            });
        }
    }

    // Calcular resumen final
    report.summary.errors = report.errors.length;
    report.summary.warnings = report.warnings.length;

    logger.info('✅ FASE 3 completada', {
        totalChecked: report.summary.totalChecked,
        valid: report.summary.valid,
        errors: report.summary.errors,
        warnings: report.summary.warnings
    });

    return report;
}

// Ejecutar si se llama directamente
const isMainModule = import.meta.url === `file://${process.argv[1]}` ||
    import.meta.url.endsWith(process.argv[1]?.replace(/\\/g, '/') || '') ||
    process.argv[1]?.includes('fase3-eventos-validation');

if (isMainModule || process.argv.length > 2) {
    const vehicleIdentifiers = process.argv[2]?.split(',') || ['DOBACK023', 'DOBACK027', 'DOBACK028'];
    const startDateStr = process.argv[3] || '2025-10-01';
    const endDateStr = process.argv[4] || '2025-10-31';

    const startDate = new Date(startDateStr);
    const endDate = new Date(endDateStr);
    endDate.setHours(23, 59, 59, 999);

    auditFase3Eventos(vehicleIdentifiers, startDate, endDate)
        .then(report => {
            // Guardar reporte JSON
            const reportDir = join(__dirname, '../../../../docs/AUDITORIA/reportes');
            mkdirSync(reportDir, { recursive: true });

            const reportPath = join(reportDir, `fase3-eventos-${new Date().toISOString().split('T')[0]}.json`);
            writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf-8');

            logger.info(`✅ Reporte guardado en: ${reportPath}`);

            // Mostrar resumen
            console.log('\n📊 RESUMEN FASE 3 - EVENTOS:');
            console.log(`⚠️ NOTA: Esta auditoría se realiza sobre segmentos con fallos conocidos (FASE 2)`);
            console.log(`Total sesiones validadas: ${report.summary.totalChecked}`);
            console.log(`Eventos válidos: ${report.summary.valid}`);
            console.log(`Errores encontrados: ${report.summary.errors}`);
            console.log(`Warnings encontrados: ${report.summary.warnings}`);

            if (report.errors.length > 0) {
                console.log('\n❌ ERRORES CRÍTICOS:');
                report.errors.slice(0, 10).forEach((error, i) => {
                    console.log(`${i + 1}. [${error.severidad}] ${error.tipo}: ${error.descripcion}`);
                });
                if (report.errors.length > 10) {
                    console.log(`... y ${report.errors.length - 10} errores más`);
                }
            }

            if (report.warnings.length > 0) {
                console.log('\n⚠️ WARNINGS:');
                report.warnings.slice(0, 10).forEach((warning, i) => {
                    console.log(`${i + 1}. ${warning.tipo}: ${warning.descripcion}`);
                });
                if (report.warnings.length > 10) {
                    console.log(`... y ${report.warnings.length - 10} warnings más`);
                }
            }

            process.exit(0);
        })
        .catch(error => {
            logger.error('❌ Error en auditoría FASE 3:', error);
            process.exit(1);
        })
        .finally(() => {
            prisma.$disconnect();
        });
}

export { auditFase3Eventos };
export type { ValidationReport };

