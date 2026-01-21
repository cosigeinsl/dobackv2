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

const prisma = new PrismaClient();

async function investigarProblemas() {
    console.log('='.repeat(80));
    console.log('🔍 INVESTIGACIÓN PROFUNDA DE PROBLEMAS EN SUBIDA');
    console.log('='.repeat(80));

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
        console.log('❌ No hay sesiones recientes para analizar');
        await prisma.$disconnect();
        return;
    }

    const sesion = sesiones[0];
    console.log(`\n📊 Analizando sesión: ${sesion.id}`);
    console.log(`   Inicio: ${sesion.startTime.toISOString()}`);
    const endTime = sesion.endTime || new Date();
    console.log(`   Fin: ${endTime.toISOString()}`);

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

    console.log(`\n📊 Mediciones con SI < 0.50: ${medicionesConEventos.length}`);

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

    console.log(`📊 Eventos generados: ${eventos.length}`);
    console.log(`⚠️  Diferencia: ${eventos.length - medicionesConEventos.length} eventos más que mediciones con SI < 0.50`);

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

    console.log(`\n📊 Timestamps con múltiples eventos: ${timestampsDuplicados.length}`);
    if (timestampsDuplicados.length > 0) {
        console.log(`\n   Primeros 10 timestamps duplicados:`);
        timestampsDuplicados.slice(0, 10).forEach(([timestamp, eventos]) => {
            console.log(`     ${timestamp}: ${eventos.length} eventos`);
            eventos.forEach(e => {
                console.log(`       - ${e.type} (${e.severity})`);
            });
        });
    }

    // 4. Analizar distribución de SI en eventos
    console.log(`\n📊 Análisis de SI en eventos:`);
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
        console.log(`   Total con SI válido: ${siEnEventos.length}`);
        console.log(`   Mínimo: ${siEnEventos[0].toFixed(4)}`);
        console.log(`   Máximo: ${siEnEventos[siEnEventos.length - 1].toFixed(4)}`);
        console.log(`   Promedio: ${(siEnEventos.reduce((a, b) => a + b, 0) / siEnEventos.length).toFixed(4)}`);
        console.log(`   Mediana: ${siEnEventos[Math.floor(siEnEventos.length / 2)].toFixed(4)}`);
        
        // Distribución
        const graves = siEnEventos.filter(si => si < 0.20).length;
        const moderadas = siEnEventos.filter(si => si >= 0.20 && si < 0.35).length;
        const leves = siEnEventos.filter(si => si >= 0.35 && si < 0.50).length;
        const fueraRango = siEnEventos.filter(si => si >= 0.50).length;
        
        console.log(`\n   Distribución:`);
        console.log(`     GRAVE (SI < 0.20): ${graves}`);
        console.log(`     MODERADA (0.20 ≤ SI < 0.35): ${moderadas}`);
        console.log(`     LEVE (0.35 ≤ SI < 0.50): ${leves}`);
        if (fueraRango > 0) {
            console.log(`     ⚠️  FUERA DE RANGO (SI ≥ 0.50): ${fueraRango} - ESTO NO DEBERÍA PASAR`);
        }
    }

    // 5. Analizar errores de escala
    console.log(`\n📊 Análisis de errores de escala:`);
    const mediciones = await prisma.stabilityMeasurement.findMany({
        where: { sessionId: sesion.id },
        select: { az: true },
        take: 10000 // Muestra
    });

    if (mediciones.length > 0) {
        const avgAz = mediciones.reduce((sum, m) => sum + (m.az || 0), 0) / mediciones.length;
        const diferencia = Math.abs(avgAz - 9.81);
        
        console.log(`   az promedio: ${avgAz.toFixed(3)} m/s²`);
        console.log(`   Esperado: 9.81 m/s² (gravedad)`);
        console.log(`   Diferencia: ${diferencia.toFixed(3)} m/s²`);
        
        if (diferencia > 3.0) {
            console.log(`   ⚠️  POSIBLE ERROR DE ESCALA: diferencia > 3.0 m/s²`);
            console.log(`   → Revisar SCALE_FACTOR en RobustStabilityParser`);
            console.log(`   → Verificar que la conversión mg → m/s² sea correcta`);
        } else {
            console.log(`   ✅ az está dentro del rango esperado`);
        }

        // Analizar distribución de az
        const azValores = mediciones.map(m => m.az || 0).filter(az => az !== 0);
        if (azValores.length > 0) {
            azValores.sort((a, b) => a - b);
            console.log(`\n   Distribución de az:`);
            console.log(`     Mínimo: ${azValores[0].toFixed(3)} m/s²`);
            console.log(`     Máximo: ${azValores[azValores.length - 1].toFixed(3)} m/s²`);
            console.log(`     Mediana: ${azValores[Math.floor(azValores.length / 2)].toFixed(3)} m/s²`);
            
            const fueraRango = azValores.filter(az => Math.abs(az - 9.81) > 3.0).length;
            if (fueraRango > 0) {
                console.log(`     ⚠️  Valores fuera de rango (±3.0 m/s²): ${fueraRango} (${((fueraRango / azValores.length) * 100).toFixed(2)}%)`);
            }
        }
    }

    // 6. Analizar correlación entre mediciones y eventos
    console.log(`\n📊 Correlación mediciones ↔ eventos:`);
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
        console.log(`   ⚠️  Eventos sin medición correspondiente: ${eventosSinMedicion.length}`);
        console.log(`   → Esto puede indicar interpolación GPS o eventos generados por otros criterios`);
    } else {
        console.log(`   ✅ Todos los eventos tienen medición correspondiente`);
    }

    // 7. Analizar tipos de eventos
    console.log(`\n📊 Análisis de tipos de eventos:`);
    const tipos = new Map<string, number>();
    for (const evento of eventos) {
        const tipo = evento.type || 'DESCONOCIDO';
        tipos.set(tipo, (tipos.get(tipo) || 0) + 1);
    }

    console.log(`   Tipos únicos: ${tipos.size}`);
    console.log(`\n   Distribución:`);
    Array.from(tipos.entries())
        .sort((a, b) => b[1] - a[1])
        .forEach(([tipo, count]) => {
            console.log(`     ${tipo}: ${count} (${((count / eventos.length) * 100).toFixed(1)}%)`);
        });

    // 8. Verificar si hay eventos con múltiples tipos (separados por coma)
    const eventosMultiples = eventos.filter(e => e.type && e.type.includes(','));
    console.log(`\n📊 Eventos con múltiples tipos: ${eventosMultiples.length} (${((eventosMultiples.length / eventos.length) * 100).toFixed(1)}%)`);
    if (eventosMultiples.length > 0) {
        console.log(`   → Esto es normal: un evento puede tener múltiples etiquetas`);
        console.log(`   → Ejemplo: "DERIVA_PELIGROSA,RIESGO_VUELCO_FRONTAL"`);
    }

    await prisma.$disconnect();
}

investigarProblemas().catch(console.error);
