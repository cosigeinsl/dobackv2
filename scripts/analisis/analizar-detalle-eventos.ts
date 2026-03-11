/**
 * 🔍 ANÁLISIS DETALLADO DE EVENTOS
 * 
 * Analiza por qué se generan tantos eventos y si hay problemas
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

async function analizarDetalleEventos() {
    logger.info('='.repeat(80));
    logger.info('🔍 ANÁLISIS DETALLADO DE EVENTOS DE ESTABILIDAD');
    logger.info('='.repeat(80));

    // Obtener sesiones recientes
    const sesiones = await prisma.session.findMany({
        where: {
            createdAt: {
                gte: new Date(Date.now() - 24 * 60 * 60 * 1000)
            }
        },
        select: { id: true, startTime: true, endTime: true },
        orderBy: { createdAt: 'desc' },
        take: 5
    });

    for (const sesion of sesiones) {
        logger.info(`\n📊 Sesión: ${sesion.id.substring(0, 8)}...`);
        logger.info(`   Inicio: ${sesion.startTime.toISOString()}`);
        const endTime = sesion.endTime || new Date();
        logger.info(`   Fin: ${endTime.toISOString()}`);
        
        const duracion = (endTime.getTime() - sesion.startTime.getTime()) / 1000 / 60;
        logger.info(`   Duración: ${duracion.toFixed(1)} minutos`);

        // Obtener mediciones
        const mediciones = await prisma.stabilityMeasurement.findMany({
            where: { sessionId: sesion.id },
            select: { si: true, timestamp: true },
            orderBy: { timestamp: 'asc' }
        });

        logger.info(`   Total mediciones: ${mediciones.length.toLocaleString()}`);
        logger.info(`   Frecuencia: ${(mediciones.length / duracion).toFixed(1)} mediciones/minuto`);

        // Analizar SI
        const siValores = mediciones.map(m => Number(m.si)).filter(si => !isNaN(si));
        const siConEventos = siValores.filter(si => si < 0.50);
        const siGraves = siValores.filter(si => si < 0.20);
        const siModeradas = siValores.filter(si => si >= 0.20 && si < 0.35);
        const siLeves = siValores.filter(si => si >= 0.35 && si < 0.50);

        logger.info(`\n   Análisis de SI:`);
        logger.info(`     Con eventos (SI < 0.50): ${siConEventos.length} (${((siConEventos.length / siValores.length) * 100).toFixed(2)}%)`);
        logger.info(`     GRAVE (SI < 0.20): ${siGraves.length}`);
        logger.info(`     MODERADA (0.20 ≤ SI < 0.35): ${siModeradas.length}`);
        logger.info(`     LEVE (0.35 ≤ SI < 0.50): ${siLeves.length}`);

        // Obtener eventos
        const eventos = await prisma.stability_events.findMany({
            where: { session_id: sesion.id },
            select: { 
                severity: true, 
                type: true,
                timestamp: true,
                details: true
            }
        });

        logger.info(`\n   Eventos generados: ${eventos.length}`);
        
        // Analizar distribución temporal
        if (eventos.length > 0) {
            const eventosPorMinuto = new Map<number, number>();
            for (const evento of eventos) {
                const minutosDesdeInicio = Math.floor(
                    (evento.timestamp.getTime() - sesion.startTime.getTime()) / 1000 / 60
                );
                eventosPorMinuto.set(minutosDesdeInicio, (eventosPorMinuto.get(minutosDesdeInicio) || 0) + 1);
            }

            const minutosConEventos = Array.from(eventosPorMinuto.entries())
                .sort((a, b) => b[1] - a[1])
                .slice(0, 5);

            logger.info(`\n   Minutos con más eventos:`);
            for (const [minuto, count] of minutosConEventos) {
                logger.info(`     Minuto ${minuto}: ${count} eventos`);
            }

            // Analizar tipos de eventos
            const tipos = new Map<string, number>();
            for (const evento of eventos) {
                const tipo = evento.type || 'DESCONOCIDO';
                tipos.set(tipo, (tipos.get(tipo) || 0) + 1);
            }

            logger.info(`\n   Tipos de eventos más comunes:`);
            Array.from(tipos.entries())
                .sort((a, b) => b[1] - a[1])
                .slice(0, 5)
                .forEach(([tipo, count]) => {
                    logger.info(`     ${tipo}: ${count}`);
                });

            // Analizar SI en eventos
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
                logger.info(`\n   SI en eventos:`);
                logger.info(`     Mínimo: ${siEnEventos[0].toFixed(4)}`);
                logger.info(`     Máximo: ${siEnEventos[siEnEventos.length - 1].toFixed(4)}`);
                logger.info(`     Promedio: ${(siEnEventos.reduce((a, b) => a + b, 0) / siEnEventos.length).toFixed(4)}`);
                logger.info(`     Mediana: ${siEnEventos[Math.floor(siEnEventos.length / 2)].toFixed(4)}`);
            }
        }
    }

    await prisma.$disconnect();
}

analizarDetalleEventos().catch(logger.error);
