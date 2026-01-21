/**
 * 🔧 SCRIPT DE RECÁLCULO DE SI Y REGENERACIÓN DE EVENTOS
 * 
 * PROBLEMA IDENTIFICADO:
 * - Sesiones procesadas antes del fix de RobustStabilityParser.ts tienen SI incorrecto
 * - SI valores como 0.95 se almacenaron como 0.0095 (100x más bajo)
 * - Esto causó que no se detectaran eventos correctamente
 * 
 * SOLUCIÓN:
 * 1. Identificar sesiones con SI incorrecto (valores < 0.01 que deberían ser 100x más altos)
 * 2. Recalcular SI multiplicando por 100 en stabilityMeasurement
 * 3. Eliminar eventos existentes para esas sesiones
 * 4. Regenerar eventos usando generateStabilityEventsForSession
 * 
 * USO:
 * npx tsx src/scripts/auditoria/recalcular-si-y-eventos.ts [vehicleId] [--dry-run]
 */

import { prisma } from '../../lib/prisma';
import { createLogger } from '../../utils/logger';
import { EventDetectorWithGPS } from '../../services/EventDetectorWithGPS';

const logger = createLogger('RecalcularSI');

interface RecalculoStats {
    sesionesAnalizadas: number;
    sesionesConSIIncorrecto: number;
    medicionesCorregidas: number;
    eventosEliminados: number;
    eventosRegenerados: number;
    errores: string[];
}

/**
 * Detecta si una sesión tiene SI incorrecto
 * Criterio: Si el promedio de SI es < 0.01, probablemente está 100x más bajo
 */
async function detectarSesionesConSIIncorrecto(vehicleId?: string): Promise<string[]> {
    logger.info('🔍 Detectando sesiones con SI incorrecto...');

    // Obtener todas las sesiones con mediciones de estabilidad
    const whereClause: any = {
        stabilityMeasurements: {
            some: {}
        }
    };

    if (vehicleId) {
        whereClause.vehicleId = vehicleId;
    }

    const sessions = await prisma.session.findMany({
        where: whereClause,
        select: {
            id: true,
            vehicleId: true,
            startTime: true
        }
    });

    logger.info(`📊 Analizando ${sessions.length} sesiones...`);

    const sesionesConSIIncorrecto: string[] = [];

    for (const session of sessions) {
        // Obtener estadísticas de SI para esta sesión
        const measurements = await prisma.stabilityMeasurement.findMany({
            where: { sessionId: session.id },
            select: { si: true }
        });

        if (measurements.length === 0) continue;

        // Calcular promedio de SI
        const siValues = measurements
            .map(m => m.si)
            .filter(si => si !== null && si !== undefined && !isNaN(si));

        if (siValues.length === 0) continue;

        const avgSI = siValues.reduce((sum, si) => sum + si, 0) / siValues.length;
        const minSI = Math.min(...siValues);
        const maxSI = Math.max(...siValues);

        // Criterio: Si el promedio es < 0.01, probablemente está 100x más bajo
        // También verificamos que no haya valores > 0.1 (que indicarían que ya está correcto)
        if (avgSI < 0.01 && maxSI < 0.1) {
            logger.info(
                `⚠️ Sesión ${session.id} tiene SI incorrecto: avg=${avgSI.toFixed(4)}, min=${minSI.toFixed(4)}, max=${maxSI.toFixed(4)}`
            );
            sesionesConSIIncorrecto.push(session.id);
        }
    }

    logger.info(`✅ Encontradas ${sesionesConSIIncorrecto.length} sesiones con SI incorrecto`);
    return sesionesConSIIncorrecto;
}

/**
 * Recalcula SI multiplicando por 100 en todas las mediciones de una sesión
 */
async function recalcularSIEnSesion(sessionId: string, dryRun: boolean = false): Promise<number> {
    logger.info(`🔧 Recalculando SI para sesión ${sessionId}...`);

    const measurements = await prisma.stabilityMeasurement.findMany({
        where: { sessionId },
        select: { id: true, si: true }
    });

    let corregidas = 0;

    for (const measurement of measurements) {
        const siActual = measurement.si;
        
        // Solo corregir si SI < 0.01 (probablemente está 100x más bajo)
        if (siActual !== null && siActual !== undefined && !isNaN(siActual) && siActual < 0.01) {
            const siCorregido = siActual * 100;
            
            // Asegurar que esté en rango [0, 1]
            const siFinal = Math.min(Math.max(siCorregido, 0), 1);

            if (!dryRun) {
                await prisma.stabilityMeasurement.update({
                    where: { id: measurement.id },
                    data: { si: siFinal }
                });
            }

            corregidas++;
        }
    }

    logger.info(`✅ ${corregidas} mediciones corregidas en sesión ${sessionId}`);
    return corregidas;
}

/**
 * Elimina eventos existentes para una sesión
 */
async function eliminarEventosSesion(sessionId: string, dryRun: boolean = false): Promise<number> {
    logger.info(`🗑️ Eliminando eventos existentes para sesión ${sessionId}...`);

    const count = await prisma.stability_events.count({
        where: { session_id: sessionId }
    });

    if (count === 0) {
        logger.info(`   No hay eventos para eliminar`);
        return 0;
    }

    if (!dryRun) {
        await prisma.stability_events.deleteMany({
            where: { session_id: sessionId }
        });
    }

    logger.info(`✅ ${count} eventos eliminados`);
    return count;
}

/**
 * Regenera eventos para una sesión usando detector canónico
 */
async function regenerarEventosSesion(sessionId: string, dryRun: boolean = false): Promise<number> {
    logger.info(`🔄 Regenerando eventos para sesión ${sessionId}...`);

    if (dryRun) {
        logger.info(`   [DRY RUN] Se regenerarían eventos`);
        return 0;
    }

    try {
        // ✅ ACTUALIZADO: Usar detector canónico EventDetectorWithGPS
        const detector = new EventDetectorWithGPS();
        const resultado = await detector.detectarYGuardarEventos(sessionId);
        logger.info(`✅ ${resultado.guardados} eventos regenerados para sesión ${sessionId} (de ${resultado.total} detectados)`);
        return resultado.guardados;
    } catch (error: any) {
        logger.error(`❌ Error regenerando eventos: ${error.message}`);
        throw error;
    }
}

/**
 * Proceso principal
 */
async function main() {
    const args = process.argv.slice(2);
    const vehicleId = args.find(arg => !arg.startsWith('--'));
    const dryRun = args.includes('--dry-run');

    if (dryRun) {
        logger.warn('⚠️ MODO DRY RUN: No se realizarán cambios en la base de datos');
    }

    logger.info('🚀 Iniciando recálculo de SI y regeneración de eventos...');
    if (vehicleId) {
        logger.info(`   Vehículo: ${vehicleId}`);
    }

    const stats: RecalculoStats = {
        sesionesAnalizadas: 0,
        sesionesConSIIncorrecto: 0,
        medicionesCorregidas: 0,
        eventosEliminados: 0,
        eventosRegenerados: 0,
        errores: []
    };

    try {
        // 1. Detectar sesiones con SI incorrecto
        const sesionesConSIIncorrecto = await detectarSesionesConSIIncorrecto(vehicleId);
        stats.sesionesConSIIncorrecto = sesionesConSIIncorrecto.length;

        if (sesionesConSIIncorrecto.length === 0) {
            logger.info('✅ No se encontraron sesiones con SI incorrecto');
            return;
        }

        logger.info(`\n📋 Procesando ${sesionesConSIIncorrecto.length} sesiones...\n`);

        // 2. Procesar cada sesión
        for (let i = 0; i < sesionesConSIIncorrecto.length; i++) {
            const sessionId = sesionesConSIIncorrecto[i];
            logger.info(`\n[${i + 1}/${sesionesConSIIncorrecto.length}] Procesando sesión ${sessionId}...`);

            try {
                // 2.1. Recalcular SI
                const corregidas = await recalcularSIEnSesion(sessionId, dryRun);
                stats.medicionesCorregidas += corregidas;

                // 2.2. Eliminar eventos existentes
                const eliminados = await eliminarEventosSesion(sessionId, dryRun);
                stats.eventosEliminados += eliminados;

                // 2.3. Regenerar eventos
                const regenerados = await regenerarEventosSesion(sessionId, dryRun);
                stats.eventosRegenerados += regenerados;

                stats.sesionesAnalizadas++;
            } catch (error: any) {
                const errorMsg = `Error procesando sesión ${sessionId}: ${error.message}`;
                logger.error(`❌ ${errorMsg}`);
                stats.errores.push(errorMsg);
            }
        }

        // 3. Resumen final
        logger.info('\n' + '='.repeat(60));
        logger.info('📊 RESUMEN FINAL');
        logger.info('='.repeat(60));
        logger.info(`Sesiones analizadas: ${stats.sesionesAnalizadas}`);
        logger.info(`Sesiones con SI incorrecto: ${stats.sesionesConSIIncorrecto}`);
        logger.info(`Mediciones corregidas: ${stats.medicionesCorregidas}`);
        logger.info(`Eventos eliminados: ${stats.eventosEliminados}`);
        logger.info(`Eventos regenerados: ${stats.eventosRegenerados}`);
        if (stats.errores.length > 0) {
            logger.error(`\n❌ Errores (${stats.errores.length}):`);
            stats.errores.forEach(err => logger.error(`   - ${err}`));
        }
        logger.info('='.repeat(60));

    } catch (error: any) {
        logger.error(`❌ Error fatal: ${error.message}`);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar
main().catch(error => {
    console.error('Error:', error);
    process.exit(1);
});

