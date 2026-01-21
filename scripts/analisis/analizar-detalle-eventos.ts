/**
 * 🔍 ANÁLISIS DETALLADO DE EVENTOS
 * 
 * Analiza por qué se generan tantos eventos y si hay problemas
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function analizarDetalleEventos() {
    console.log('='.repeat(80));
    console.log('🔍 ANÁLISIS DETALLADO DE EVENTOS DE ESTABILIDAD');
    console.log('='.repeat(80));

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
        console.log(`\n📊 Sesión: ${sesion.id.substring(0, 8)}...`);
        console.log(`   Inicio: ${sesion.startTime.toISOString()}`);
        const endTime = sesion.endTime || new Date();
        console.log(`   Fin: ${endTime.toISOString()}`);
        
        const duracion = (endTime.getTime() - sesion.startTime.getTime()) / 1000 / 60;
        console.log(`   Duración: ${duracion.toFixed(1)} minutos`);

        // Obtener mediciones
        const mediciones = await prisma.stabilityMeasurement.findMany({
            where: { sessionId: sesion.id },
            select: { si: true, timestamp: true },
            orderBy: { timestamp: 'asc' }
        });

        console.log(`   Total mediciones: ${mediciones.length.toLocaleString()}`);
        console.log(`   Frecuencia: ${(mediciones.length / duracion).toFixed(1)} mediciones/minuto`);

        // Analizar SI
        const siValores = mediciones.map(m => Number(m.si)).filter(si => !isNaN(si));
        const siConEventos = siValores.filter(si => si < 0.50);
        const siGraves = siValores.filter(si => si < 0.20);
        const siModeradas = siValores.filter(si => si >= 0.20 && si < 0.35);
        const siLeves = siValores.filter(si => si >= 0.35 && si < 0.50);

        console.log(`\n   Análisis de SI:`);
        console.log(`     Con eventos (SI < 0.50): ${siConEventos.length} (${((siConEventos.length / siValores.length) * 100).toFixed(2)}%)`);
        console.log(`     GRAVE (SI < 0.20): ${siGraves.length}`);
        console.log(`     MODERADA (0.20 ≤ SI < 0.35): ${siModeradas.length}`);
        console.log(`     LEVE (0.35 ≤ SI < 0.50): ${siLeves.length}`);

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

        console.log(`\n   Eventos generados: ${eventos.length}`);
        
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

            console.log(`\n   Minutos con más eventos:`);
            for (const [minuto, count] of minutosConEventos) {
                console.log(`     Minuto ${minuto}: ${count} eventos`);
            }

            // Analizar tipos de eventos
            const tipos = new Map<string, number>();
            for (const evento of eventos) {
                const tipo = evento.type || 'DESCONOCIDO';
                tipos.set(tipo, (tipos.get(tipo) || 0) + 1);
            }

            console.log(`\n   Tipos de eventos más comunes:`);
            Array.from(tipos.entries())
                .sort((a, b) => b[1] - a[1])
                .slice(0, 5)
                .forEach(([tipo, count]) => {
                    console.log(`     ${tipo}: ${count}`);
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
                console.log(`\n   SI en eventos:`);
                console.log(`     Mínimo: ${siEnEventos[0].toFixed(4)}`);
                console.log(`     Máximo: ${siEnEventos[siEnEventos.length - 1].toFixed(4)}`);
                console.log(`     Promedio: ${(siEnEventos.reduce((a, b) => a + b, 0) / siEnEventos.length).toFixed(4)}`);
                console.log(`     Mediana: ${siEnEventos[Math.floor(siEnEventos.length / 2)].toFixed(4)}`);
            }
        }
    }

    await prisma.$disconnect();
}

analizarDetalleEventos().catch(console.error);
