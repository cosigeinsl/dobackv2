/**
 * 🔍 INVESTIGACIÓN PROFUNDA DE PROBLEMAS EN SUBIDA
 * 
 * Analiza:
 * 1. Por qué hay más eventos que mediciones con SI < 0.50
 * 2. Si hay eventos duplicados
 * 3. Errores de escala reales vs falsos positivos
 * 4. Distribución temporal de eventos
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

async function investigarProblemas() {
    logger.info('='.repeat(80));
    logger.info('🔍 INVESTIGACIÓN PROFUNDA DE PROBLEMAS EN SUBIDA');
    logger.info('='.repeat(80));

    // Obtener sesión con más eventos
    const sesiones = await prisma.session.findMany({
        where: {
            createdAt: {
                gte: new Date(Date.now() - 24 * 60 * 60 * 1000)
            }
        },
        select: { id: true, startTime: true, endTime: true },
        orderBy: { createdAt: 'desc' },
        take: 1
    });

    if (sesiones.length === 0) {
        logger.info('❌ No hay sesiones recientes para analizar');
        await prisma.$disconnect();
        return;
    }

    const sesion = sesiones[0];
    logger.info(`\n📊 Analizando sesión: ${sesion.id}`);
    logger.info(`   Inicio: ${sesion.startTime.toISOString()}`);
    const endTime = sesion.endTime || new Date();
    logger.info(`   Fin: ${endTime.toISOString()}`);

    // 1. Obtener todas las mediciones con SI < 0.50
    const medicionesConEventos = await prisma.stabilityMeasurement.findMany({
        where: {
            sessionId: sesion.id,
            si: { lt: 0.50 }
        },
        select: {
            id: true,
            timestamp: true,
            si: true,
            ax: true,
            ay: true,
            az: true,
            gx: true,
            gy: true,
            gz: true,
            roll: true
        },
        orderBy: { timestamp: 'asc' }
    });

    logger.info(`\n📊 Mediciones con SI < 0.50: ${medicionesConEventos.length}`);

    // 2. Obtener todos los eventos generados
    const eventos = await prisma.stability_events.findMany({
        where: { session_id: sesion.id },
        select: {
            id: true,
            timestamp: true,
            type: true,
            severity: true,
            details: true
        },
        orderBy: { timestamp: 'asc' }
    });

    logger.info(`📊 Eventos generados: ${eventos.length}`);
    logger.info(`⚠️  Diferencia: ${eventos.length - medicionesConEventos.length} eventos más que mediciones con SI < 0.50`);

    // 3. Analizar si hay eventos duplicados (mismo timestamp)
    const eventosPorTimestamp = new Map<string, typeof eventos>();
    for (const evento of eventos) {
        const key = evento.timestamp.toISOString();
        if (!eventosPorTimestamp.has(key)) {
            eventosPorTimestamp.set(key, []);
        }
        eventosPorTimestamp.get(key)!.push(evento);
    }

    const timestampsDuplicados = Array.from(eventosPorTimestamp.entries())
        .filter(([_, eventos]) => eventos.length > 1);

    logger.info(`\n📊 Timestamps con múltiples eventos: ${timestampsDuplicados.length}`);
    if (timestampsDuplicados.length > 0) {
        logger.info(`\n   Primeros 10 timestamps duplicados:`);
        timestampsDuplicados.slice(0, 10).forEach(([timestamp, eventos]) => {
            logger.info(`     ${timestamp}: ${eventos.length} eventos`);
            eventos.forEach(e => {
                logger.info(`       - ${e.type} (${e.severity})`);
            });
        });
    }

    // 4. Analizar distribución de SI en eventos
    logger.info(`\n📊 Análisis de SI en eventos:`);
    const siEnEventos: number[] = [];
    for (const evento of eventos) {
        const details = evento.details as any;
        const si = details?.si || details?.valores?.si || details?.si_raw;
        if (si !== null && si !== undefined && !isNaN(Number(si))) {
            siEnEventos.push(Number(si));
        }
    }

    if (siEnEventos.length > 0) {
        siEnEventos.sort((a, b) => a - b);
        logger.info(`   Total con SI válido: ${siEnEventos.length}`);
        logger.info(`   Mínimo: ${siEnEventos[0].toFixed(4)}`);
        logger.info(`   Máximo: ${siEnEventos[siEnEventos.length - 1].toFixed(4)}`);
        logger.info(`   Promedio: ${(siEnEventos.reduce((a, b) => a + b, 0) / siEnEventos.length).toFixed(4)}`);
        logger.info(`   Mediana: ${siEnEventos[Math.floor(siEnEventos.length / 2)].toFixed(4)}`);
        
        // Distribución
        const graves = siEnEventos.filter(si => si < 0.20).length;
        const moderadas = siEnEventos.filter(si => si >= 0.20 && si < 0.35).length;
        const leves = siEnEventos.filter(si => si >= 0.35 && si < 0.50).length;
        const fueraRango = siEnEventos.filter(si => si >= 0.50).length;
        
        logger.info(`\n   Distribución:`);
        logger.info(`     GRAVE (SI < 0.20): ${graves}`);
        logger.info(`     MODERADA (0.20 ≤ SI < 0.35): ${moderadas}`);
        logger.info(`     LEVE (0.35 ≤ SI < 0.50): ${leves}`);
        if (fueraRango > 0) {
            logger.info(`     ⚠️  FUERA DE RANGO (SI ≥ 0.50): ${fueraRango} - ESTO NO DEBERÍA PASAR`);
        }
    }

    // 5. Analizar errores de escala
    logger.info(`\n📊 Análisis de errores de escala:`);
    const mediciones = await prisma.stabilityMeasurement.findMany({
        where: { sessionId: sesion.id },
        select: { az: true },
        take: 10000 // Muestra
    });

    if (mediciones.length > 0) {
        const avgAz = mediciones.reduce((sum, m) => sum + (m.az || 0), 0) / mediciones.length;
        const diferencia = Math.abs(avgAz - 9.81);
        
        logger.info(`   az promedio: ${avgAz.toFixed(3)} m/s²`);
        logger.info(`   Esperado: 9.81 m/s² (gravedad)`);
        logger.info(`   Diferencia: ${diferencia.toFixed(3)} m/s²`);
        
        if (diferencia > 3.0) {
            logger.info(`   ⚠️  POSIBLE ERROR DE ESCALA: diferencia > 3.0 m/s²`);
            logger.info(`   → Revisar SCALE_FACTOR en RobustStabilityParser`);
            logger.info(`   → Verificar que la conversión mg → m/s² sea correcta`);
        } else {
            logger.info(`   ✅ az está dentro del rango esperado`);
        }

        // Analizar distribución de az
        const azValores = mediciones.map(m => m.az || 0).filter(az => az !== 0);
        if (azValores.length > 0) {
            azValores.sort((a, b) => a - b);
            logger.info(`\n   Distribución de az:`);
            logger.info(`     Mínimo: ${azValores[0].toFixed(3)} m/s²`);
            logger.info(`     Máximo: ${azValores[azValores.length - 1].toFixed(3)} m/s²`);
            logger.info(`     Mediana: ${azValores[Math.floor(azValores.length / 2)].toFixed(3)} m/s²`);
            
            const fueraRango = azValores.filter(az => Math.abs(az - 9.81) > 3.0).length;
            if (fueraRango > 0) {
                logger.info(`     ⚠️  Valores fuera de rango (±3.0 m/s²): ${fueraRango} (${((fueraRango / azValores.length) * 100).toFixed(2)}%)`);
            }
        }
    }

    // 6. Analizar correlación entre mediciones y eventos
    logger.info(`\n📊 Correlación mediciones ↔ eventos:`);
    const medicionesConEventosMap = new Map<string, typeof medicionesConEventos>();
    for (const m of medicionesConEventos) {
        const key = m.timestamp.toISOString();
        if (!medicionesConEventosMap.has(key)) {
            medicionesConEventosMap.set(key, []);
        }
        medicionesConEventosMap.get(key)!.push(m);
    }

    const eventosSinMedicion: typeof eventos = [];
    for (const evento of eventos) {
        const key = evento.timestamp.toISOString();
        if (!medicionesConEventosMap.has(key)) {
            eventosSinMedicion.push(evento);
        }
    }

    if (eventosSinMedicion.length > 0) {
        logger.info(`   ⚠️  Eventos sin medición correspondiente: ${eventosSinMedicion.length}`);
        logger.info(`   → Esto puede indicar interpolación GPS o eventos generados por otros criterios`);
    } else {
        logger.info(`   ✅ Todos los eventos tienen medición correspondiente`);
    }

    // 7. Analizar tipos de eventos
    logger.info(`\n📊 Análisis de tipos de eventos:`);
    const tipos = new Map<string, number>();
    for (const evento of eventos) {
        const tipo = evento.type || 'DESCONOCIDO';
        tipos.set(tipo, (tipos.get(tipo) || 0) + 1);
    }

    logger.info(`   Tipos únicos: ${tipos.size}`);
    logger.info(`\n   Distribución:`);
    Array.from(tipos.entries())
        .sort((a, b) => b[1] - a[1])
        .forEach(([tipo, count]) => {
            logger.info(`     ${tipo}: ${count} (${((count / eventos.length) * 100).toFixed(1)}%)`);
        });

    // 8. Verificar si hay eventos con múltiples tipos (separados por coma)
    const eventosMultiples = eventos.filter(e => e.type && e.type.includes(','));
    logger.info(`\n📊 Eventos con múltiples tipos: ${eventosMultiples.length} (${((eventosMultiples.length / eventos.length) * 100).toFixed(1)}%)`);
    if (eventosMultiples.length > 0) {
        logger.info(`   → Esto es normal: un evento puede tener múltiples etiquetas`);
        logger.info(`   → Ejemplo: "DERIVA_PELIGROSA,RIESGO_VUELCO_FRONTAL"`);
    }

    await prisma.$disconnect();
}

investigarProblemas().catch(logger.error);
