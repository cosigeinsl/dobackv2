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

dotenv.config({ path: path.join(__dirname, '../../.env') });

const prisma = new PrismaClient();

const VEHICLE_ID = '57fb462e-129a-4d4b-b6d2-414deadc5ba6';
const PERIOD_START = new Date('2025-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2025-10-31T23:59:59.999Z');

async function investigarEventos() {
    console.log('\n🔬 ========================================');
    console.log('🔬 INVESTIGACIÓN DETALLADA: EVENTOS');
    console.log('🔬 ========================================\n');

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
    console.log(`📋 Sesiones: ${sessionIds.length}\n`);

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

    console.log(`📊 Total eventos en BD: ${eventos.length}\n`);

    // Analizar por tipo
    const porTipo: Record<string, any[]> = {};
    eventos.forEach(e => {
        const tipo = e.type || 'DESCONOCIDO';
        if (!porTipo[tipo]) porTipo[tipo] = [];
        porTipo[tipo].push(e);
    });

    console.log(`📊 EVENTOS POR TIPO:`);
    Object.entries(porTipo).forEach(([tipo, lista]) => {
        console.log(`   ${tipo}: ${lista.length}`);
    });
    console.log('');

    // Analizar eventos muy cercanos (posibles duplicados)
    console.log(`🔍 ANALIZANDO EVENTOS MUY CERCANOS:\n`);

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

    console.log(`📊 Eventos agrupados (ventana 5s): ${eventosAgrupados.length}`);
    console.log(`📊 Eventos originales: ${eventos.length}`);
    console.log(`📊 Reducción: ${eventos.length - eventosAgrupados.length} eventos agrupados\n`);

    // Analizar grupos con múltiples eventos
    const gruposMultiples = eventosAgrupados.filter(g => g.eventos.length > 1);
    console.log(`🔍 Grupos con múltiples eventos: ${gruposMultiples.length}\n`);

    if (gruposMultiples.length > 0) {
        console.log(`📋 PRIMEROS 10 GRUPOS CON MÚLTIPLES EVENTOS:`);
        gruposMultiples.slice(0, 10).forEach((grupo, idx) => {
            console.log(`\n   Grupo ${idx + 1}:`);
            console.log(`   Timestamp: ${grupo.timestamp.toISOString()}`);
            console.log(`   Eventos: ${grupo.eventos.length}`);
            console.log(`   Tipos: ${Array.from(grupo.tipos).join(', ')}`);
            console.log(`   Severidades: ${Array.from(grupo.severidades).join(', ')}`);
            
            grupo.eventos.forEach((e, i) => {
                const si = (e.details as any)?.si || (e.details as any)?.valores?.si || 'N/A';
                console.log(`     ${i + 1}. ${e.type} (${e.severity}) - SI: ${si} - ${e.timestamp.toISOString()}`);
            });
        });
        console.log('');
    }

    // Analizar eventos por severidad
    const porSeveridad: Record<string, number> = {};
    eventos.forEach(e => {
        const sev = e.severity || 'DESCONOCIDA';
        porSeveridad[sev] = (porSeveridad[sev] || 0) + 1;
    });

    console.log(`📊 EVENTOS POR SEVERIDAD:`);
    Object.entries(porSeveridad).forEach(([sev, count]) => {
        console.log(`   ${sev}: ${count}`);
    });
    console.log('');

    // Analizar eventos por SI (índice de estabilidad)
    const eventosConSI = eventos.filter(e => {
        const si = (e.details as any)?.si || (e.details as any)?.valores?.si;
        return si !== null && si !== undefined;
    });

    console.log(`📊 Eventos con SI: ${eventosConSI.length} / ${eventos.length}`);

    const siValues = eventosConSI.map(e => {
        const si = (e.details as any)?.si || (e.details as any)?.valores?.si;
        return typeof si === 'number' ? si : parseFloat(si);
    }).filter(si => !isNaN(si));

    if (siValues.length > 0) {
        const siMin = Math.min(...siValues);
        const siMax = Math.max(...siValues);
        const siAvg = siValues.reduce((a, b) => a + b, 0) / siValues.length;
        
        console.log(`   SI mínimo: ${siMin.toFixed(3)}`);
        console.log(`   SI máximo: ${siMax.toFixed(3)}`);
        console.log(`   SI promedio: ${siAvg.toFixed(3)}\n`);

        // Contar por rangos de SI
        const rangoCritico = siValues.filter(si => si < 0.20).length;
        const rangoModerado = siValues.filter(si => si >= 0.20 && si < 0.35).length;
        const rangoLeve = siValues.filter(si => si >= 0.35 && si < 0.50).length;
        
        console.log(`📊 EVENTOS POR RANGO DE SI:`);
        console.log(`   Crítico (<0.20): ${rangoCritico}`);
        console.log(`   Moderado (0.20-0.35): ${rangoModerado}`);
        console.log(`   Leve (0.35-0.50): ${rangoLeve}`);
        console.log(`   Normal (>=0.50): ${eventos.length - eventosConSI.length}\n`);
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

    console.log(`🔄 Duplicados exactos (mismo timestamp+tipo+severidad+sesión): ${duplicadosExactos}\n`);

    // Analizar distribución temporal
    console.log(`📅 DISTRIBUCIÓN TEMPORAL:`);
    const porDia: Record<string, number> = {};
    eventos.forEach(e => {
        const dia = e.timestamp.toISOString().split('T')[0];
        porDia[dia] = (porDia[dia] || 0) + 1;
    });

    const diasConEventos = Object.entries(porDia).sort((a, b) => b[1] - a[1]);
    console.log(`   Días con eventos: ${diasConEventos.length}`);
    diasConEventos.slice(0, 10).forEach(([dia, count]) => {
        console.log(`   ${dia}: ${count} eventos`);
    });
    console.log('');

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

    console.log(`📊 Eventos agrupados (ventana 30s): ${eventosAgrupados30s.length}`);
    console.log(`📊 Reducción: ${eventos.length - eventosAgrupados30s.length} eventos agrupados\n`);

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

    console.log(`📊 Eventos agrupados (ventana 2min): ${eventosAgrupados2m.length}`);
    console.log(`📊 Reducción: ${eventos.length - eventosAgrupados2m.length} eventos agrupados\n`);

    // Resumen
    console.log(`\n📊 RESUMEN:`);
    console.log(`   Total eventos en BD: ${eventos.length}`);
    console.log(`   Agrupados (5s): ${eventosAgrupados.length}`);
    console.log(`   Agrupados (30s): ${eventosAgrupados30s.length}`);
    console.log(`   Agrupados (2min): ${eventosAgrupados2m.length}`);
    console.log(`   Reporte esperado: 12 eventos\n`);

    console.log(`💡 CONCLUSIÓN:`);
    if (eventosAgrupados2m.length <= 15) {
        console.log(`   ✅ Con agrupación de 2 minutos se acerca al reporte (${eventosAgrupados2m.length} vs 12)`);
    } else if (eventosAgrupados30s.length <= 15) {
        console.log(`   ⚠️ Con agrupación de 30 segundos: ${eventosAgrupados30s.length} eventos`);
        console.log(`   💡 El reporte puede usar agrupación más agresiva o filtros adicionales`);
    } else {
        console.log(`   ⚠️ Incluso con agrupación agresiva hay más eventos que el reporte`);
        console.log(`   💡 El reporte puede tener filtros adicionales (por severidad, tipo, etc.)`);
    }
}

async function main() {
    try {
        await investigarEventos();
    } catch (error) {
        console.error('\n❌ Error:', error);
        if (error instanceof Error) {
            console.error('Stack:', error.stack);
        }
    } finally {
        await prisma.$disconnect();
    }
}

main();

