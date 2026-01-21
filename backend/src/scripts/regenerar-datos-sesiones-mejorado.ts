/**
 * 🔄 REGENERAR DATOS DE SESIONES - VERSIÓN MEJORADA
 * 
 * Mejoras:
 * - Detección de sesiones grandes
 * - Timeout dinámico según tamaño
 * - Procesamiento secuencial para sesiones grandes
 * - Retry logic con backoff exponencial
 * - Mejor logging de errores
 */

import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';

const logger = createLogger('RegenerarDatosSesiones');

interface Options {
    force: boolean;
    onlyEvents: boolean;
    onlySegments: boolean;
    onlyViolations: boolean;
}

// Thresholds para clasificar sesiones
const LARGE_SESSION_THRESHOLD = 50000;  // >50K mediciones = sesión grande
const HUGE_SESSION_THRESHOLD = 100000;  // >100K mediciones = sesión enorme

async function regenerarDatosSesiones(organizationId: string, options: Options): Promise<void> {
    logger.info('\n🔄 REGENERACIÓN DE DATOS DE SESIONES (VERSIÓN MEJORADA)');
    logger.info('='.repeat(80));
    logger.info(`Organización: ${organizationId}`);
    logger.info(`Opciones:`, options);
    logger.info('-'.repeat(80));

    try {
        // 1. Obtener todas las sesiones con conteo de mediciones
        const sessions = await prisma.session.findMany({
            where: { organizationId },
            select: { id: true, vehicleId: true, startTime: true },
            orderBy: { startTime: 'desc' }
        });

        logger.info(`\n📊 Sesiones encontradas: ${sessions.length}`);

        if (sessions.length === 0) {
            logger.info('❌ No hay sesiones para procesar');
            return;
        }

        // 2. Clasificar sesiones por tamaño
        logger.info('\n📏 Clasificando sesiones por tamaño...');
        const sessionSizes = new Map<string, number>();
        
        for (const session of sessions) {
            const count = await prisma.stabilityMeasurement.count({
                where: { sessionId: session.id }
            });
            sessionSizes.set(session.id, count);
        }

        const largeSessions = sessions.filter(s => 
            (sessionSizes.get(s.id) || 0) >= LARGE_SESSION_THRESHOLD
        );
        const normalSessions = sessions.filter(s => 
            (sessionSizes.get(s.id) || 0) < LARGE_SESSION_THRESHOLD
        );

        logger.info(`   Sesiones grandes (≥${LARGE_SESSION_THRESHOLD.toLocaleString()}): ${largeSessions.length}`);
        logger.info(`   Sesiones normales (<${LARGE_SESSION_THRESHOLD.toLocaleString()}): ${normalSessions.length}`);

        let eventosRegenerados = 0;
        let errores = 0;

        const { EventDetectorWithGPS } = await import('../services/EventDetectorWithGPS');

        // 3. Procesar sesiones grandes SECUENCIALMENTE con timeout aumentado
        if (largeSessions.length > 0) {
            logger.info(`\n🐘 PROCESANDO ${largeSessions.length} SESIONES GRANDES (secuencial)...`);
            
            for (let i = 0; i < largeSessions.length; i++) {
                const session = largeSessions[i];
                const size = sessionSizes.get(session.id) || 0;
                const progress = `[${i + 1}/${largeSessions.length}]`;
                
                // Timeout dinámico
                const timeout = size >= HUGE_SESSION_THRESHOLD 
                    ? 20 * 60 * 1000  // 20 minutos para sesiones enormes
                    : 15 * 60 * 1000; // 15 minutos para sesiones grandes
                
                logger.info(`${progress} Procesando sesión grande: ${session.id.substring(0, 8)}... (${size.toLocaleString()} mediciones, timeout: ${timeout / 60000} min)`);
                
                try {
                    const result = await Promise.race([
                        processSessionWithRetry(session.id, options, EventDetectorWithGPS),
                        new Promise((_, reject) => 
                            setTimeout(() => reject(new Error(`Timeout después de ${timeout / 60000} minutos`)), timeout)
                        )
                    ]) as { eventos: number; total: number };
                    
                    eventosRegenerados += result.eventos;
                    logger.info(`${progress} ✅ Eventos: ${result.eventos} (de ${result.total} detectados)`);
                } catch (error: any) {
                    errores++;
                    logger.error(`${progress} ❌ Error: ${error.message}`);
                }
            }
        }

        // 4. Procesar sesiones normales en PARALELO
        if (normalSessions.length > 0) {
            logger.info(`\n⚡ PROCESANDO ${normalSessions.length} SESIONES NORMALES (paralelo, lote de 3)...`);
            
            const BATCH_SIZE = 3;
            const processSession = async (session: any, index: number) => {
                const progress = `[${index}/${normalSessions.length}]`;
                try {
                    if (options.force) {
                        await prisma.stability_events.deleteMany({
                            where: { session_id: session.id }
                        });
                    }
                    
                    const detector = new EventDetectorWithGPS();
                    const resultado = await detector.detectarYGuardarEventos(session.id);
                    return { eventos: resultado.guardados, total: resultado.total, progress };
                } catch (error: any) {
                    logger.error(`${progress} ❌ Error: ${error.message}`);
                    return { eventos: 0, total: 0, progress, error: true };
                }
            };

            for (let i = 0; i < normalSessions.length; i += BATCH_SIZE) {
                const batch = normalSessions.slice(i, i + BATCH_SIZE);
                const batchResults = await Promise.allSettled(
                    batch.map((session, batchIndex) => 
                        processSession(session, i + batchIndex + 1)
                    )
                );
                
                batchResults.forEach((result, batchIndex) => {
                    if (result.status === 'fulfilled') {
                        if (result.value.error) {
                            errores++;
                        } else {
                            eventosRegenerados += result.value.eventos;
                            logger.info(`${result.value.progress} ✅ Eventos: ${result.value.eventos} (de ${result.value.total} detectados) para ${batch[batchIndex].id.substring(0, 8)}...`);
                        }
                    } else {
                        errores++;
                        logger.error(`[${i + batchIndex + 1}/${normalSessions.length}] ❌ Error crítico: ${result.reason?.message || 'Error desconocido'}`);
                    }
                });
                
                const progreso = Math.min(i + BATCH_SIZE, normalSessions.length);
                const porcentaje = ((progreso / normalSessions.length) * 100).toFixed(1);
                logger.info(`\n📊 Progreso sesiones normales: ${progreso}/${normalSessions.length} (${porcentaje}%) - ${eventosRegenerados} eventos - ${errores} errores`);
            }
        }

        // 5. Resumen
        logger.info('\n' + '='.repeat(80));
        logger.info('📊 RESUMEN:');
        logger.info(`   Eventos regenerados: ${eventosRegenerados.toLocaleString()}`);
        logger.info(`   Errores: ${errores}`);
        logger.info(`   Sesiones grandes procesadas: ${largeSessions.length}`);
        logger.info(`   Sesiones normales procesadas: ${normalSessions.length}`);
        logger.info('='.repeat(80));

    } catch (error: any) {
        logger.error('❌ Error en regeneración:', error);
        throw error;
    }
}

async function processSessionWithRetry(
    sessionId: string, 
    options: Options, 
    EventDetectorWithGPS: any,
    maxRetries = 2
): Promise<{ eventos: number; total: number }> {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            if (options.force) {
                await prisma.stability_events.deleteMany({
                    where: { session_id: sessionId }
                });
            }
            
            const detector = new EventDetectorWithGPS();
            const resultado = await detector.detectarYGuardarEventos(sessionId);
            return { eventos: resultado.guardados, total: resultado.total };
        } catch (error: any) {
            if (attempt === maxRetries) {
                throw error;
            }
            const delay = Math.pow(2, attempt) * 1000; // 2s, 4s
            logger.warn(`   Intento ${attempt}/${maxRetries} falló, reintentando en ${delay / 1000}s...`);
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }
    throw new Error('Todos los intentos fallaron');
}

// Parsear argumentos
const organizationId = process.argv[2];
const options: Options = {
    force: process.argv.includes('--force'),
    onlyEvents: process.argv.includes('--only-events'),
    onlySegments: process.argv.includes('--only-segments'),
    onlyViolations: process.argv.includes('--only-violations')
};

if (!organizationId) {
    console.error('❌ Error: Se requiere organizationId');
    process.exit(1);
}

regenerarDatosSesiones(organizationId, options)
    .then(() => {
        logger.info('\n✅ Regeneración completada');
        process.exit(0);
    })
    .catch((error) => {
        logger.error('❌ Error:', error);
        process.exit(1);
    });
