/**
 * Script para regenerar segmentos operacionales del DOBACK024 - 20/11/2025
 * 
 * Ejecuta generateOperationalSegments() para cada sesión del día
 * y muestra el resultado antes/después
 */

import { PrismaClient } from '@prisma/client';
import { generateOperationalSegments } from '../src/services/OperationalKeyCalculator.js';

const prisma = new PrismaClient();

async function regenerarSegmentosDoback024() {
    try {
        console.log('🔄 Regenerando segmentos operacionales para DOBACK024 - 20/11/2025\n');
        
        // 1. Buscar vehículo
        const vehiculo = await prisma.vehicle.findFirst({
            where: {
                OR: [
                    { identifier: { contains: 'DOBACK024', mode: 'insensitive' } },
                    { name: { contains: '0696MXZ', mode: 'insensitive' } }
                ]
            }
        });

        if (!vehiculo) {
            console.log('❌ Vehículo no encontrado');
            return;
        }

        console.log(`✅ Vehículo: ${vehiculo.identifier} (${vehiculo.name})`);
        console.log(`   ID: ${vehiculo.id}\n`);

        // 2. Buscar sesiones del 20/11
        const sesiones = await prisma.session.findMany({
            where: {
                vehicleId: vehiculo.id,
                startTime: {
                    gte: new Date('2025-11-20T00:00:00'),
                    lt: new Date('2025-11-21T00:00:00')
                }
            },
            orderBy: { startTime: 'asc' }
        });

        console.log(`📅 Encontradas ${sesiones.length} sesiones\n`);

        for (const sesion of sesiones) {
            console.log('═══════════════════════════════════════');
            console.log(`📊 Sesión: ${sesion.id}`);
            console.log(`   Inicio: ${sesion.startTime.toISOString()}`);
            console.log(`   Fin: ${sesion.endTime.toISOString()}`);
            console.log('═══════════════════════════════════════\n');

            // Mostrar segmentos ANTES
            const segmentosAntes = await prisma.operational_state_segments.groupBy({
                by: ['clave'],
                where: { sessionId: sesion.id },
                _sum: { durationSeconds: true }
            });

            console.log('❌ ANTES DE LA CORRECCIÓN:');
            if (segmentosAntes.length === 0) {
                console.log('   (sin segmentos)');
            } else {
                segmentosAntes.forEach(seg => {
                    const minutos = Math.round((seg._sum.durationSeconds || 0) / 60);
                    const nombreClave = ['TALLER', 'PARQUE', 'EMERGENCIA', 'INCENDIO', '', 'REGRESO'][seg.clave];
                    console.log(`   Clave ${seg.clave} (${nombreClave}): ${minutos} min`);
                });
            }

            // Calcular % antes
            let clave2Antes = 0, clave3Antes = 0, clave5Antes = 0;
            segmentosAntes.forEach(seg => {
                if (seg.clave === 2) clave2Antes = seg._sum.durationSeconds || 0;
                if (seg.clave === 3) clave3Antes = seg._sum.durationSeconds || 0;
                if (seg.clave === 5) clave5Antes = seg._sum.durationSeconds || 0;
            });

            const tiempoRotativoAntes = clave2Antes + clave3Antes;
            const tiempoFueraParqueAntes = clave2Antes + clave3Antes + clave5Antes;
            const porcentajeAntes = tiempoFueraParqueAntes > 0 
                ? (tiempoRotativoAntes / tiempoFueraParqueAntes) * 100 
                : 0;

            console.log(`   % Rotativo: ${porcentajeAntes.toFixed(1)}%\n`);

            // REGENERAR SEGMENTOS
            console.log('🔄 Regenerando segmentos con nueva lógica...');
            
            try {
                const segmentosGenerados = await generateOperationalSegments(sesion.id);
                console.log(`✅ ${segmentosGenerados.length} segmentos generados\n`);
            } catch (error) {
                console.log(`❌ Error: ${error.message}\n`);
                continue;
            }

            // Mostrar segmentos DESPUÉS
            const segmentosDespues = await prisma.operational_state_segments.groupBy({
                by: ['clave'],
                where: { sessionId: sesion.id },
                _sum: { durationSeconds: true }
            });

            console.log('✅ DESPUÉS DE LA CORRECCIÓN:');
            if (segmentosDespues.length === 0) {
                console.log('   (sin segmentos)');
            } else {
                segmentosDespues.forEach(seg => {
                    const minutos = Math.round((seg._sum.durationSeconds || 0) / 60);
                    const nombreClave = ['TALLER', 'PARQUE', 'EMERGENCIA', 'INCENDIO', '', 'REGRESO'][seg.clave];
                    console.log(`   Clave ${seg.clave} (${nombreClave}): ${minutos} min`);
                });
            }

            // Calcular % después
            let clave2Despues = 0, clave3Despues = 0, clave5Despues = 0;
            segmentosDespues.forEach(seg => {
                if (seg.clave === 2) clave2Despues = seg._sum.durationSeconds || 0;
                if (seg.clave === 3) clave3Despues = seg._sum.durationSeconds || 0;
                if (seg.clave === 5) clave5Despues = seg._sum.durationSeconds || 0;
            });

            const tiempoRotativoDespues = clave2Despues + clave3Despues;
            const tiempoFueraParqueDespues = clave2Despues + clave3Despues + clave5Despues;
            const porcentajeDespues = tiempoFueraParqueDespues > 0 
                ? (tiempoRotativoDespues / tiempoFueraParqueDespues) * 100 
                : 0;

            console.log(`   % Rotativo: ${porcentajeDespues.toFixed(1)}%`);
            
            if (porcentajeDespues > porcentajeAntes) {
                console.log(`   🎉 MEJORA: +${(porcentajeDespues - porcentajeAntes).toFixed(1)}%`);
            }
            console.log('\n');
        }

        // RESUMEN FINAL
        console.log('═══════════════════════════════════════');
        console.log('📊 RESUMEN TOTAL DEL DÍA');
        console.log('═══════════════════════════════════════\n');

        const sessionIds = sesiones.map(s => s.id);
        const segmentosTotales = await prisma.operational_state_segments.groupBy({
            by: ['clave'],
            where: { sessionId: { in: sessionIds } },
            _sum: { durationSeconds: true }
        });

        segmentosTotales.forEach(seg => {
            const minutos = Math.round((seg._sum.durationSeconds || 0) / 60);
            const nombreClave = ['TALLER', 'PARQUE', 'EMERGENCIA', 'INCENDIO', '', 'REGRESO'][seg.clave];
            console.log(`Clave ${seg.clave} (${nombreClave}): ${minutos} min`);
        });

        let clave2Total = 0, clave3Total = 0, clave5Total = 0;
        segmentosTotales.forEach(seg => {
            if (seg.clave === 2) clave2Total = seg._sum.durationSeconds || 0;
            if (seg.clave === 3) clave3Total = seg._sum.durationSeconds || 0;
            if (seg.clave === 5) clave5Total = seg._sum.durationSeconds || 0;
        });

        const tiempoRotativoTotal = clave2Total + clave3Total;
        const tiempoFueraParqueTotal = clave2Total + clave3Total + clave5Total;
        const porcentajeTotal = tiempoFueraParqueTotal > 0 
            ? (tiempoRotativoTotal / tiempoFueraParqueTotal) * 100 
            : 0;

        console.log(`\n% Rotativo Total: ${porcentajeTotal.toFixed(1)}%`);
        console.log(`Esperado: 51.4%`);

        if (Math.abs(porcentajeTotal - 51.4) < 2) {
            console.log('\n✅ ¡CORRECTO! Los datos ahora coinciden con el esperado\n');
        } else if (porcentajeTotal === 0) {
            console.log('\n❌ ERROR: Sigue en 0% - revisar lógica\n');
        } else {
            console.log(`\n⚠️ DISCREPANCIA: Diferencia de ${Math.abs(porcentajeTotal - 51.4).toFixed(1)}%\n`);
        }

        console.log('✅ Regeneración completada\n');

    } catch (error) {
        console.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

regenerarSegmentosDoback024();

