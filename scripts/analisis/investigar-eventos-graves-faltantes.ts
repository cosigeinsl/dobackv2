/**
 * 🔍 INVESTIGACIÓN DE EVENTOS GRAVES FALTANTES
 * 
 * Analiza por qué los eventos graves reportados en el log no se guardaron en BD.
 * 
 * Uso: npx ts-node scripts/analisis/investigar-eventos-graves-faltantes.ts [sessionId]
 */

import { PrismaClient } from '@prisma/client';
import { normalizeSI, classifySeverityFromSI } from '../../backend/src/utils/severity';

const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

interface EventAnalysis {
    id: string;
    sessionId: string;
    timestamp: Date;
    severity: string | null;
    rawSi: number | null;
    normalizedSi: number | null;
    classifiedSeverity: 'GRAVE' | 'MODERADA' | 'LEVE' | null;
    hasGPS: boolean;
    lat: number | null;
    lon: number | null;
    details: any;
}

async function investigateGraveEvents(sessionId?: string) {
    logger.info('🔍 INVESTIGANDO EVENTOS GRAVES FALTANTES\n');
    logger.info('='.repeat(80));
    
    try {
        // 1. Buscar sesiones del 2025-12-07 o la sesión especificada
        let sessions;
        if (sessionId) {
            sessions = await prisma.session.findMany({
                where: { id: sessionId },
                include: { Vehicle: true }
            });
        } else {
            const dateFrom = new Date('2025-12-07T00:00:00Z');
            const dateTo = new Date('2025-12-08T00:00:00Z');
            
            sessions = await prisma.session.findMany({
                where: {
                    startTime: {
                        gte: dateFrom,
                        lt: dateTo
                    }
                },
                include: { Vehicle: true },
                orderBy: { startTime: 'asc' }
            });
        }
        
        if (sessions.length === 0) {
            logger.error('❌ No se encontraron sesiones');
            return;
        }
        
        logger.info(`📊 Sesiones encontradas: ${sessions.length}`);
        sessions.forEach((s, i) => {
            logger.info(`   ${i + 1}. ${s.id.substring(0, 8)}... - ${s.Vehicle?.identifier || 'N/A'} - ${s.startTime.toISOString()}`);
        });
        logger.info();
        
        const sessionIds = sessions.map(s => s.id);
        
        // 2. Obtener TODOS los eventos de estas sesiones
        const allEvents = await prisma.stability_events.findMany({
            where: {
                session_id: { in: sessionIds }
            },
            orderBy: {
                timestamp: 'asc'
            }
        });
        
        logger.info(`📦 Total de eventos en BD: ${allEvents.length}\n`);
        
        // 3. Analizar eventos por severidad
        const analysis: EventAnalysis[] = [];
        const countsBySeverity: Record<string, number> = {
            GRAVE: 0,
            MODERADA: 0,
            LEVE: 0,
            null: 0
        };
        
        const countsBySiClassification: Record<string, number> = {
            GRAVE: 0,
            MODERADA: 0,
            LEVE: 0,
            null: 0
        };
        
        const eventsWithoutGPS: EventAnalysis[] = [];
        const eventsWithHighSI: EventAnalysis[] = [];
        
        for (const event of allEvents) {
            const details = event.details as any;
            const rawSi = details?.si ?? details?.valores?.si ?? null;
            const normalizedSi = normalizeSI(rawSi);
            const classifiedSeverity = classifySeverityFromSI(normalizedSi);
            
            const hasGPS = event.lat !== null && event.lon !== null && event.lat !== 0 && event.lon !== 0;
            
            analysis.push({
                id: event.id,
                sessionId: event.session_id,
                timestamp: event.timestamp,
                severity: event.severity,
                rawSi: rawSi ? Number(rawSi) : null,
                normalizedSi,
                classifiedSeverity,
                hasGPS,
                lat: event.lat,
                lon: event.lon,
                details
            });
            
            // Contar por severity guardada
            if (event.severity) {
                const upper = event.severity.toUpperCase();
                if (upper.includes('GRAVE') || upper.includes('CRITIC')) {
                    countsBySeverity.GRAVE++;
                } else if (upper.includes('MODERAD')) {
                    countsBySeverity.MODERADA++;
                } else {
                    countsBySeverity.LEVE++;
                }
            } else {
                countsBySeverity.null++;
            }
            
            // Contar por clasificación SI
            if (classifiedSeverity) {
                countsBySiClassification[classifiedSeverity]++;
            } else {
                countsBySiClassification.null++;
            }
            
            // Eventos sin GPS
            if (!hasGPS) {
                eventsWithoutGPS.push({
                    id: event.id,
                    sessionId: event.session_id,
                    timestamp: event.timestamp,
                    severity: event.severity,
                    rawSi: rawSi ? Number(rawSi) : null,
                    normalizedSi,
                    classifiedSeverity,
                    hasGPS: false,
                    lat: event.lat,
                    lon: event.lon,
                    details
                });
            }
            
            // Eventos con SI que deberían ser graves pero no lo son
            if (normalizedSi !== null && normalizedSi <= 0.20 && classifiedSeverity !== 'GRAVE') {
                eventsWithHighSI.push({
                    id: event.id,
                    sessionId: event.session_id,
                    timestamp: event.timestamp,
                    severity: event.severity,
                    rawSi: rawSi ? Number(rawSi) : null,
                    normalizedSi,
                    classifiedSeverity,
                    hasGPS,
                    lat: event.lat,
                    lon: event.lon,
                    details
                });
            }
        }
        
        // 4. Mostrar resumen
        logger.info('='.repeat(80));
        logger.info('📊 RESUMEN DE EVENTOS\n');
        
        logger.info('Por SEVERITY guardada en BD:');
        logger.info(`   GRAVE: ${countsBySeverity.GRAVE}`);
        logger.info(`   MODERADA: ${countsBySeverity.MODERADA}`);
        logger.info(`   LEVE: ${countsBySeverity.LEVE}`);
        logger.info(`   NULL: ${countsBySeverity.null}`);
        logger.info();
        
        logger.info('Por SI (clasificación correcta):');
        logger.info(`   GRAVE: ${countsBySiClassification.GRAVE}`);
        logger.info(`   MODERADA: ${countsBySiClassification.MODERADA}`);
        logger.info(`   LEVE: ${countsBySiClassification.LEVE}`);
        logger.info(`   NULL (SI > 0.50): ${countsBySiClassification.null}`);
        logger.info();
        
        // 5. Análisis de eventos graves
        const graveEvents = analysis.filter(e => e.classifiedSeverity === 'GRAVE');
        logger.info('='.repeat(80));
        logger.info('🔴 ANÁLISIS DE EVENTOS GRAVES\n');
        
        logger.info(`Total de eventos graves (SI <= 0.20): ${graveEvents.length}`);
        logger.info(`   Con GPS: ${graveEvents.filter(e => e.hasGPS).length}`);
        logger.info(`   Sin GPS: ${graveEvents.filter(e => !e.hasGPS).length}`);
        logger.info();
        
        if (graveEvents.length > 0) {
            logger.info('Muestra de eventos graves (primeros 10):');
            logger.info('ID (corto) | SI | Severity BD | Tiene GPS | Timestamp');
            logger.info('-'.repeat(80));
            
            graveEvents.slice(0, 10).forEach(e => {
                const idShort = e.id.substring(0, 8);
                const si = e.normalizedSi !== null ? e.normalizedSi.toFixed(4) : 'NULL';
                const severityBd = e.severity || 'NULL';
                const gps = e.hasGPS ? 'SÍ' : 'NO';
                
                logger.info(
                    `${idShort}... | ${si.padEnd(6)} | ${severityBd.padEnd(12)} | ${gps.padEnd(8)} | ${e.timestamp.toISOString()}`
                );
            });
            logger.info();
        }
        
        // 6. Eventos sin GPS
        logger.info('='.repeat(80));
        logger.info('📍 EVENTOS SIN GPS\n');
        
        logger.info(`Total de eventos sin GPS: ${eventsWithoutGPS.length}`);
        if (eventsWithoutGPS.length > 0) {
            const severityBreakdown = eventsWithoutGPS.reduce((acc, e) => {
                const sev = e.classifiedSeverity || 'null';
                acc[sev] = (acc[sev] || 0) + 1;
                return acc;
            }, {} as Record<string, number>);
            
            logger.info('   Desglose por severidad:');
            Object.entries(severityBreakdown).forEach(([sev, count]) => {
                logger.info(`     ${sev}: ${count}`);
            });
        }
        logger.info();
        
        // 7. Eventos con SI bajo pero clasificados incorrectamente
        logger.info('='.repeat(80));
        logger.info('⚠️ EVENTOS CON SI <= 0.20 PERO NO CLASIFICADOS COMO GRAVE\n');
        
        logger.info(`Total: ${eventsWithHighSI.length}`);
        if (eventsWithHighSI.length > 0) {
            logger.info('   Estos eventos tienen SI <= 0.20 pero no están clasificados como GRAVE');
            logger.info('   Muestra (primeros 5):');
            eventsWithHighSI.slice(0, 5).forEach(e => {
                logger.info(`     ${e.id.substring(0, 8)}... - SI: ${e.normalizedSi?.toFixed(4)} - Severity BD: ${e.severity || 'NULL'} - Clasificado: ${e.classifiedSeverity || 'NULL'}`);
            });
        }
        logger.info();
        
        // 8. Comparación con log
        logger.info('='.repeat(80));
        logger.info('📋 COMPARACIÓN CON LOG DE SUBIDA\n');
        
        logger.info('Log reportó:');
        logger.info('   GRAVE: 35');
        logger.info('   MODERADA: 163');
        logger.info('   LEVE: 29691');
        logger.info('   Total: 29889');
        logger.info();
        
        logger.info('BD contiene:');
        logger.info(`   GRAVE (por SI): ${countsBySiClassification.GRAVE}`);
        logger.info(`   MODERADA (por SI): ${countsBySiClassification.MODERADA}`);
        logger.info(`   LEVE (por SI): ${countsBySiClassification.LEVE}`);
        logger.info(`   Total: ${allEvents.length}`);
        logger.info();
        
        const diferenciaGraves = 35 - countsBySiClassification.GRAVE;
        logger.info(`⚠️ Diferencia en eventos graves: ${diferenciaGraves} eventos faltantes`);
        logger.info();
        
        if (diferenciaGraves > 0) {
            logger.info('Posibles causas:');
            logger.info('   1. Eventos graves fueron descartados por falta de GPS');
            logger.info('   2. Eventos graves fueron descartados por estar en geocercas');
            logger.info('   3. Eventos graves fueron reclasificados como moderadas/leves');
            logger.info('   4. Error en el proceso de guardado');
            logger.info('   5. La tercera sesión omitida contenía eventos graves');
        }
        
        logger.info('='.repeat(80));
        logger.info('✅ INVESTIGACIÓN COMPLETADA\n');
        
    } catch (error) {
        logger.error('❌ Error en investigación:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar
const sessionId = process.argv[2];
investigateGraveEvents(sessionId).catch(logger.error);
