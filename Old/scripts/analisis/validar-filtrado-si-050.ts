/**
 * ✅ VALIDACIÓN POST-CORRECCIÓN: FILTRADO SI > 0.50
 * 
 * Verifica que no se guarden nuevos eventos con SI > 0.50 después de las correcciones.
 * 
 * Uso: npx ts-node scripts/analisis/validar-filtrado-si-050.ts [days]
 */

import { PrismaClient } from '@prisma/client';
import { normalizeSI } from '../../backend/src/utils/severity';

const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

async function validateFiltering(days: number = 1) {
    logger.info('✅ VALIDACIÓN POST-CORRECCIÓN: FILTRADO SI > 0.50\n');
    logger.info('='.repeat(80));
    
    try {
        // 1. Buscar eventos creados en los últimos N días
        const dateFrom = new Date();
        dateFrom.setDate(dateFrom.getDate() - days);
        
        logger.info(`🔍 Buscando eventos creados desde: ${dateFrom.toISOString()}\n`);
        
        const recentEvents = await prisma.stability_events.findMany({
            where: {
                timestamp: {
                    gte: dateFrom
                }
            },
            orderBy: {
                timestamp: 'desc'
            },
            take: 10000 // Limitar para no sobrecargar
        });
        
        logger.info(`📊 Eventos encontrados en los últimos ${days} día(s): ${recentEvents.length}\n`);
        
        if (recentEvents.length === 0) {
            logger.info('ℹ️  No hay eventos recientes para validar\n');
            return;
        }
        
        // 2. Analizar eventos con SI > 0.50
        const eventsWithHighSI: Array<{
            id: string;
            sessionId: string;
            timestamp: Date;
            rawSi: number;
            normalizedSi: number;
            severity: string | null;
        }> = [];
        
        for (const event of recentEvents) {
            const details = event.details as any;
            const rawSi = details?.si ?? details?.valores?.si ?? null;
            const normalizedSi = normalizeSI(rawSi);
            
            if (normalizedSi !== null && normalizedSi > 0.50) {
                eventsWithHighSI.push({
                    id: event.id,
                    sessionId: event.session_id,
                    timestamp: event.timestamp,
                    rawSi: rawSi ? Number(rawSi) : 0,
                    normalizedSi,
                    severity: event.severity
                });
            }
        }
        
        // 3. Mostrar resultados
        logger.info('='.repeat(80));
        logger.info('📊 RESULTADOS DE VALIDACIÓN\n');
        
        if (eventsWithHighSI.length === 0) {
            logger.info('✅ ÉXITO: No se encontraron eventos con SI > 0.50 en eventos recientes');
            logger.info('   El filtrado está funcionando correctamente.\n');
        } else {
            logger.info(`❌ ERROR: Se encontraron ${eventsWithHighSI.length} eventos con SI > 0.50`);
            logger.info('   Estos eventos NO deberían haberse guardado.\n');
            
            logger.info('Eventos problemáticos:');
            logger.info('ID (corto) | SI | Severity | Timestamp');
            logger.info('-'.repeat(80));
            
            eventsWithHighSI.slice(0, 20).forEach(e => {
                const idShort = e.id.substring(0, 8);
                const si = e.normalizedSi.toFixed(4);
                const severity = e.severity || 'NULL';
                
                logger.info(
                    `${idShort}... | ${si.padEnd(6)} | ${severity.padEnd(9)} | ${e.timestamp.toISOString()}`
                );
            });
            
            if (eventsWithHighSI.length > 20) {
                logger.info(`\n   ... y ${eventsWithHighSI.length - 20} más`);
            }
            logger.info();
            
            // Agrupar por sesión
            const bySession = new Map<string, typeof eventsWithHighSI>();
            for (const event of eventsWithHighSI) {
                if (!bySession.has(event.sessionId)) {
                    bySession.set(event.sessionId, []);
                }
                bySession.get(event.sessionId)!.push(event);
            }
            
            logger.info(`📦 Sesiones afectadas: ${bySession.size}`);
            logger.info('\nSesiones con eventos problemáticos:');
            for (const [sessionId, events] of bySession.entries()) {
                logger.info(`   ${sessionId.substring(0, 8)}... - ${events.length} eventos`);
            }
            logger.info();
        }
        
        // 4. Estadísticas generales
        logger.info('='.repeat(80));
        logger.info('📊 ESTADÍSTICAS GENERALES\n');
        
        const totalEvents = recentEvents.length;
        const validEvents = totalEvents - eventsWithHighSI.length;
        const percentageValid = totalEvents > 0 ? ((validEvents / totalEvents) * 100).toFixed(2) : '0.00';
        
        logger.info(`Total de eventos analizados: ${totalEvents}`);
        logger.info(`Eventos válidos (SI <= 0.50): ${validEvents} (${percentageValid}%)`);
        logger.info(`Eventos inválidos (SI > 0.50): ${eventsWithHighSI.length} (${(100 - Number(percentageValid)).toFixed(2)}%)`);
        logger.info();
        
        // 5. Recomendaciones
        if (eventsWithHighSI.length > 0) {
            logger.info('='.repeat(80));
            logger.info('⚠️  RECOMENDACIONES\n');
            
            logger.info('1. Verificar que todos los detectores tengan el filtro SI > 0.50');
            logger.info('2. Revisar logs de procesamiento para identificar el detector responsable');
            logger.info('3. Ejecutar tests unitarios para validar el filtrado');
            logger.info('4. Considerar eliminar estos eventos con el script de limpieza');
            logger.info();
        }
        
        logger.info('='.repeat(80));
        logger.info('✅ VALIDACIÓN COMPLETADA\n');
        
    } catch (error) {
        logger.error('❌ Error en validación:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar
const days = parseInt(process.argv[2]) || 1;
validateFiltering(days).catch(logger.error);
