/**
 * 🔬 INVESTIGACIÓN DETALLADA: EVENTOS DE ESTABILIDAD
 * 
 * Analiza por qué hay 34 eventos calculados vs 12 del reporte
 * 
 * @version 1.0
 * @date 2025-11-17
 */

import { PrismaClient } from '@prisma/client';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { logger } from '../utils/logger';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const prisma = new PrismaClient();

const VEHICLE_ID = '57fb462e-129a-4d4b-b6d2-414deadc5ba6';
const PERIOD_START = new Date('2025-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2025-10-31T23:59:59.999Z');

async function investigarEventos() {
    logger.info('\n🔬 ========================================');
    logger.info('🔬 INVESTIGACIÓN DETALLADA: EVENTOS');
    logger.info('🔬 ========================================\n');

    // Obtener sesiones
    const sesiones = await prisma.session.findMany({
        where: {
            vehicleId: VEHICLE_ID,
            startTime: {
                gte: PERIOD_START,
                lte: PERIOD_END
            }
        },
        select: { id: true, startTime: true, endTime: true }
    });

    const sessionIds = sesiones.map(s => s.id);
    logger.info(`📋 Sesiones: ${sessionIds.length}\n`);

    // Obtener todos los eventos
    const eventos = await prisma.stability_events.findMany({
        where: {
            session_id: { in: sessionIds },
            timestamp: {
                gte: PERIOD_START,
                lte: PERIOD_END
            }
        },
        orderBy: { timestamp: 'asc' },
        include: {
            Session: {
                select: {
                    id: true,
                    startTime: true,
                    endTime: true
                }
            }
        }
    });

    logger.info(`📊 Total eventos en BD: ${eventos.length}\n`);

    // Analizar por tipo
    const porTipo: Record<string, any[]> = {};
    eventos.forEach(e => {
        const tipo = e.type || 'DESCONOCIDO';
        if (!porTipo[tipo]) porTipo[tipo] = [];
        porTipo[tipo].push(e);
    });

    logger.info(`📊 EVENTOS POR TIPO:`);
    Object.entries(porTipo).forEach(([tipo, lista]) => {
        logger.info(`   ${tipo}: ${lista.length}`);
    });
    logger.info('');

    // Analizar eventos muy cercanos (posibles duplicados)
    logger.info(`🔍 ANALIZANDO EVENTOS MUY CERCANOS:\n`);

    const eventosAgrupados: Array<{
        timestamp: Date;
        eventos: any[];
        tipos: Set<string>;
        severidades: Set<string>;
    }> = [];

    // Agrupar eventos en ventanas de 5 segundos
    eventos.forEach(evento => {
        const eventoTime = evento.timestamp.getTime();
        
        // Buscar grupo existente dentro de 5 segundos
        let grupoEncontrado = false;
        for (const grupo of eventosAgrupados) {
            const grupoTime = grupo.timestamp.getTime();
            const diferencia = Math.abs(eventoTime - grupoTime);
            
            if (diferencia <= 5000) { // 5 segundos
                grupo.eventos.push(evento);
                grupo.tipos.add(evento.type || 'DESCONOCIDO');
                grupo.severidades.add(evento.severity || 'DESCONOCIDA');
                grupoEncontrado = true;
                break;
            }
        }
        
        if (!grupoEncontrado) {
            eventosAgrupados.push({
                timestamp: evento.timestamp,
                eventos: [evento],
                tipos: new Set([evento.type || 'DESCONOCIDO']),
                severidades: new Set([evento.severity || 'DESCONOCIDA'])
            });
        }
    });

    logger.info(`📊 Eventos agrupados (ventana 5s): ${eventosAgrupados.length}`);
    logger.info(`📊 Eventos originales: ${eventos.length}`);
    logger.info(`📊 Reducción: ${eventos.length - eventosAgrupados.length} eventos agrupados\n`);

    // Analizar grupos con múltiples eventos
    const gruposMultiples = eventosAgrupados.filter(g => g.eventos.length > 1);
    logger.info(`🔍 Grupos con múltiples eventos: ${gruposMultiples.length}\n`);

    if (gruposMultiples.length > 0) {
        logger.info(`📋 PRIMEROS 10 GRUPOS CON MÚLTIPLES EVENTOS:`);
        gruposMultiples.slice(0, 10).forEach((grupo, idx) => {
            logger.info(`\n   Grupo ${idx + 1}:`);
            logger.info(`   Timestamp: ${grupo.timestamp.toISOString()}`);
            logger.info(`   Eventos: ${grupo.eventos.length}`);
            logger.info(`   Tipos: ${Array.from(grupo.tipos).join(', ')}`);
            logger.info(`   Severidades: ${Array.from(grupo.severidades).join(', ')}`);
            
            grupo.eventos.forEach((e, i) => {
                const si = (e.details as any)?.si || (e.details as any)?.valores?.si || 'N/A';
                logger.info(`     ${i + 1}. ${e.type} (${e.severity}) - SI: ${si} - ${e.timestamp.toISOString()}`);
            });
        });
        logger.info('');
    }

    // Analizar eventos por severidad
    const porSeveridad: Record<string, number> = {};
    eventos.forEach(e => {
        const sev = e.severity || 'DESCONOCIDA';
        porSeveridad[sev] = (porSeveridad[sev] || 0) + 1;
    });

    logger.info(`📊 EVENTOS POR SEVERIDAD:`);
    Object.entries(porSeveridad).forEach(([sev, count]) => {
        logger.info(`   ${sev}: ${count}`);
    });
    logger.info('');

    // Analizar eventos por SI (índice de estabilidad)
    const eventosConSI = eventos.filter(e => {
        const si = (e.details as any)?.si || (e.details as any)?.valores?.si;
        return si !== null && si !== undefined;
    });

    logger.info(`📊 Eventos con SI: ${eventosConSI.length} / ${eventos.length}`);

    const siValues = eventosConSI.map(e => {
        const si = (e.details as any)?.si || (e.details as any)?.valores?.si;
        return typeof si === 'number' ? si : parseFloat(si);
    }).filter(si => !isNaN(si));

    if (siValues.length > 0) {
        const siMin = Math.min(...siValues);
        const siMax = Math.max(...siValues);
        const siAvg = siValues.reduce((a, b) => a + b, 0) / siValues.length;
        
        logger.info(`   SI mínimo: ${siMin.toFixed(3)}`);
        logger.info(`   SI máximo: ${siMax.toFixed(3)}`);
        logger.info(`   SI promedio: ${siAvg.toFixed(3)}\n`);

        // Contar por rangos de SI
        const rangoCritico = siValues.filter(si => si < 0.20).length;
        const rangoModerado = siValues.filter(si => si >= 0.20 && si < 0.35).length;
        const rangoLeve = siValues.filter(si => si >= 0.35 && si < 0.50).length;
        
        logger.info(`📊 EVENTOS POR RANGO DE SI:`);
        logger.info(`   Crítico (<0.20): ${rangoCritico}`);
        logger.info(`   Moderado (0.20-0.35): ${rangoModerado}`);
        logger.info(`   Leve (0.35-0.50): ${rangoLeve}`);
        logger.info(`   Normal (>=0.50): ${eventos.length - eventosConSI.length}\n`);
    }

    // Analizar si hay eventos duplicados exactos
    const eventosUnicos = new Map<string, any>();
    let duplicadosExactos = 0;
    
    eventos.forEach(e => {
        const key = `${e.session_id}_${e.timestamp.toISOString()}_${e.type}_${e.severity}`;
        if (eventosUnicos.has(key)) {
            duplicadosExactos++;
        } else {
            eventosUnicos.set(key, e);
        }
    });

    logger.info(`🔄 Duplicados exactos (mismo timestamp+tipo+severidad+sesión): ${duplicadosExactos}\n`);

    // Analizar distribución temporal
    logger.info(`📅 DISTRIBUCIÓN TEMPORAL:`);
    const porDia: Record<string, number> = {};
    eventos.forEach(e => {
        const dia = e.timestamp.toISOString().split('T')[0];
        porDia[dia] = (porDia[dia] || 0) + 1;
    });

    const diasConEventos = Object.entries(porDia).sort((a, b) => b[1] - a[1]);
    logger.info(`   Días con eventos: ${diasConEventos.length}`);
    diasConEventos.slice(0, 10).forEach(([dia, count]) => {
        logger.info(`   ${dia}: ${count} eventos`);
    });
    logger.info('');

    // Simular agrupación más agresiva (30 segundos)
    const eventosAgrupados30s: Array<{
        timestamp: Date;
        eventos: any[];
        tipos: Set<string>;
    }> = [];

    eventos.forEach(evento => {
        const eventoTime = evento.timestamp.getTime();
        
        let grupoEncontrado = false;
        for (const grupo of eventosAgrupados30s) {
            const grupoTime = grupo.timestamp.getTime();
            const diferencia = Math.abs(eventoTime - grupoTime);
            
            if (diferencia <= 30000) { // 30 segundos
                grupo.eventos.push(evento);
                grupo.tipos.add(evento.type || 'DESCONOCIDO');
                grupoEncontrado = true;
                break;
            }
        }
        
        if (!grupoEncontrado) {
            eventosAgrupados30s.push({
                timestamp: evento.timestamp,
                eventos: [evento],
                tipos: new Set([evento.type || 'DESCONOCIDO'])
            });
        }
    });

    logger.info(`📊 Eventos agrupados (ventana 30s): ${eventosAgrupados30s.length}`);
    logger.info(`📊 Reducción: ${eventos.length - eventosAgrupados30s.length} eventos agrupados\n`);

    // Simular agrupación muy agresiva (2 minutos)
    const eventosAgrupados2m: Array<{
        timestamp: Date;
        eventos: any[];
        tipos: Set<string>;
    }> = [];

    eventos.forEach(evento => {
        const eventoTime = evento.timestamp.getTime();
        
        let grupoEncontrado = false;
        for (const grupo of eventosAgrupados2m) {
            const grupoTime = grupo.timestamp.getTime();
            const diferencia = Math.abs(eventoTime - grupoTime);
            
            if (diferencia <= 120000) { // 2 minutos
                grupo.eventos.push(evento);
                grupo.tipos.add(evento.type || 'DESCONOCIDO');
                grupoEncontrado = true;
                break;
            }
        }
        
        if (!grupoEncontrado) {
            eventosAgrupados2m.push({
                timestamp: evento.timestamp,
                eventos: [evento],
                tipos: new Set([evento.type || 'DESCONOCIDO'])
            });
        }
    });

    logger.info(`📊 Eventos agrupados (ventana 2min): ${eventosAgrupados2m.length}`);
    logger.info(`📊 Reducción: ${eventos.length - eventosAgrupados2m.length} eventos agrupados\n`);

    // Resumen
    logger.info(`\n📊 RESUMEN:`);
    logger.info(`   Total eventos en BD: ${eventos.length}`);
    logger.info(`   Agrupados (5s): ${eventosAgrupados.length}`);
    logger.info(`   Agrupados (30s): ${eventosAgrupados30s.length}`);
    logger.info(`   Agrupados (2min): ${eventosAgrupados2m.length}`);
    logger.info(`   Reporte esperado: 12 eventos\n`);

    logger.info(`💡 CONCLUSIÓN:`);
    if (eventosAgrupados2m.length <= 15) {
        logger.info(`   ✅ Con agrupación de 2 minutos se acerca al reporte (${eventosAgrupados2m.length} vs 12)`);
    } else if (eventosAgrupados30s.length <= 15) {
        logger.info(`   ⚠️ Con agrupación de 30 segundos: ${eventosAgrupados30s.length} eventos`);
        logger.info(`   💡 El reporte puede usar agrupación más agresiva o filtros adicionales`);
    } else {
        logger.info(`   ⚠️ Incluso con agrupación agresiva hay más eventos que el reporte`);
        logger.info(`   💡 El reporte puede tener filtros adicionales (por severidad, tipo, etc.)`);
    }
}

async function main() {
    try {
        await investigarEventos();
    } catch (error) {
        logger.error('\n❌ Error:', error);
        if (error instanceof Error) {
            logger.error('Stack:', error.stack);
        }
    } finally {
        await prisma.$disconnect();
    }
}

main();

