/**
 * 🔍 INVESTIGACIÓN DE EVENTOS GRAVES FALTANTES
 * 
 * Analiza por qué los eventos graves reportados en el log no se guardaron en BD.
 * 
 * Uso: npx ts-node scripts/analisis/investigar-eventos-graves-faltantes.ts [sessionId]
 */

import { PrismaClient } from '@prisma/client';
import { normalizeSI, classifySeverityFromSI } from '../../backend/src/utils/severity';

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
    console.log('🔍 INVESTIGANDO EVENTOS GRAVES FALTANTES\n');
    console.log('='.repeat(80));
    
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
            console.error('❌ No se encontraron sesiones');
            return;
        }
        
        console.log(`📊 Sesiones encontradas: ${sessions.length}`);
        sessions.forEach((s, i) => {
            console.log(`   ${i + 1}. ${s.id.substring(0, 8)}... - ${s.Vehicle?.identifier || 'N/A'} - ${s.startTime.toISOString()}`);
        });
        console.log();
        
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
        
        console.log(`📦 Total de eventos en BD: ${allEvents.length}\n`);
        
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
        console.log('='.repeat(80));
        console.log('📊 RESUMEN DE EVENTOS\n');
        
        console.log('Por SEVERITY guardada en BD:');
        console.log(`   GRAVE: ${countsBySeverity.GRAVE}`);
        console.log(`   MODERADA: ${countsBySeverity.MODERADA}`);
        console.log(`   LEVE: ${countsBySeverity.LEVE}`);
        console.log(`   NULL: ${countsBySeverity.null}`);
        console.log();
        
        console.log('Por SI (clasificación correcta):');
        console.log(`   GRAVE: ${countsBySiClassification.GRAVE}`);
        console.log(`   MODERADA: ${countsBySiClassification.MODERADA}`);
        console.log(`   LEVE: ${countsBySiClassification.LEVE}`);
        console.log(`   NULL (SI > 0.50): ${countsBySiClassification.null}`);
        console.log();
        
        // 5. Análisis de eventos graves
        const graveEvents = analysis.filter(e => e.classifiedSeverity === 'GRAVE');
        console.log('='.repeat(80));
        console.log('🔴 ANÁLISIS DE EVENTOS GRAVES\n');
        
        console.log(`Total de eventos graves (SI <= 0.20): ${graveEvents.length}`);
        console.log(`   Con GPS: ${graveEvents.filter(e => e.hasGPS).length}`);
        console.log(`   Sin GPS: ${graveEvents.filter(e => !e.hasGPS).length}`);
        console.log();
        
        if (graveEvents.length > 0) {
            console.log('Muestra de eventos graves (primeros 10):');
            console.log('ID (corto) | SI | Severity BD | Tiene GPS | Timestamp');
            console.log('-'.repeat(80));
            
            graveEvents.slice(0, 10).forEach(e => {
                const idShort = e.id.substring(0, 8);
                const si = e.normalizedSi !== null ? e.normalizedSi.toFixed(4) : 'NULL';
                const severityBd = e.severity || 'NULL';
                const gps = e.hasGPS ? 'SÍ' : 'NO';
                
                console.log(
                    `${idShort}... | ${si.padEnd(6)} | ${severityBd.padEnd(12)} | ${gps.padEnd(8)} | ${e.timestamp.toISOString()}`
                );
            });
            console.log();
        }
        
        // 6. Eventos sin GPS
        console.log('='.repeat(80));
        console.log('📍 EVENTOS SIN GPS\n');
        
        console.log(`Total de eventos sin GPS: ${eventsWithoutGPS.length}`);
        if (eventsWithoutGPS.length > 0) {
            const severityBreakdown = eventsWithoutGPS.reduce((acc, e) => {
                const sev = e.classifiedSeverity || 'null';
                acc[sev] = (acc[sev] || 0) + 1;
                return acc;
            }, {} as Record<string, number>);
            
            console.log('   Desglose por severidad:');
            Object.entries(severityBreakdown).forEach(([sev, count]) => {
                console.log(`     ${sev}: ${count}`);
            });
        }
        console.log();
        
        // 7. Eventos con SI bajo pero clasificados incorrectamente
        console.log('='.repeat(80));
        console.log('⚠️ EVENTOS CON SI <= 0.20 PERO NO CLASIFICADOS COMO GRAVE\n');
        
        console.log(`Total: ${eventsWithHighSI.length}`);
        if (eventsWithHighSI.length > 0) {
            console.log('   Estos eventos tienen SI <= 0.20 pero no están clasificados como GRAVE');
            console.log('   Muestra (primeros 5):');
            eventsWithHighSI.slice(0, 5).forEach(e => {
                console.log(`     ${e.id.substring(0, 8)}... - SI: ${e.normalizedSi?.toFixed(4)} - Severity BD: ${e.severity || 'NULL'} - Clasificado: ${e.classifiedSeverity || 'NULL'}`);
            });
        }
        console.log();
        
        // 8. Comparación con log
        console.log('='.repeat(80));
        console.log('📋 COMPARACIÓN CON LOG DE SUBIDA\n');
        
        console.log('Log reportó:');
        console.log('   GRAVE: 35');
        console.log('   MODERADA: 163');
        console.log('   LEVE: 29691');
        console.log('   Total: 29889');
        console.log();
        
        console.log('BD contiene:');
        console.log(`   GRAVE (por SI): ${countsBySiClassification.GRAVE}`);
        console.log(`   MODERADA (por SI): ${countsBySiClassification.MODERADA}`);
        console.log(`   LEVE (por SI): ${countsBySiClassification.LEVE}`);
        console.log(`   Total: ${allEvents.length}`);
        console.log();
        
        const diferenciaGraves = 35 - countsBySiClassification.GRAVE;
        console.log(`⚠️ Diferencia en eventos graves: ${diferenciaGraves} eventos faltantes`);
        console.log();
        
        if (diferenciaGraves > 0) {
            console.log('Posibles causas:');
            console.log('   1. Eventos graves fueron descartados por falta de GPS');
            console.log('   2. Eventos graves fueron descartados por estar en geocercas');
            console.log('   3. Eventos graves fueron reclasificados como moderadas/leves');
            console.log('   4. Error en el proceso de guardado');
            console.log('   5. La tercera sesión omitida contenía eventos graves');
        }
        
        console.log('='.repeat(80));
        console.log('✅ INVESTIGACIÓN COMPLETADA\n');
        
    } catch (error) {
        console.error('❌ Error en investigación:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar
const sessionId = process.argv[2];
investigateGraveEvents(sessionId).catch(console.error);
