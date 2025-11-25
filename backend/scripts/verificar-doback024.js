import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function verificarDoback024() {
    try {
        console.log('🔍 Buscando vehículo DOBACK024...');
        
        const vehiculo = await prisma.vehicle.findFirst({
            where: {
                OR: [
                    { identifier: { contains: 'DOBACK024', mode: 'insensitive' } },
                    { name: { contains: '0696MXZ', mode: 'insensitive' } },
                    { name: { contains: '11.11' } }
                ]
            }
        });

        if (!vehiculo) {
            console.log('❌ Vehículo DOBACK024 NO encontrado');
            return;
        }

        console.log(`✅ Vehículo encontrado: ${vehiculo.identifier} (${vehiculo.name})`);
        console.log(`   ID: ${vehiculo.id}`);
        console.log(`   OrgID: ${vehiculo.organizationId}\n`);

        console.log('🔍 Buscando sesiones del 20/11/2025...');
        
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

        console.log(`${sesiones.length === 0 ? '❌' : '✅'} Encontradas ${sesiones.length} sesiones\n`);

        if (sesiones.length === 0) {
            console.log('⚠️ NO HAY SESIONES PARA EL 20/11/2025');
            console.log('   Los archivos NO han sido procesados.');
            console.log('   SOLUCIÓN: Ejecutar /api/upload/process-all-cmadrid\n');
            return;
        }

        for (const sesion of sesiones) {
            console.log(`📅 Sesión ${sesion.id}`);
            console.log(`   Inicio: ${sesion.startTime.toISOString()}`);
            console.log(`   Fin: ${sesion.endTime.toISOString()}`);
            console.log(`   Status: ${sesion.status}`);

            // Verificar mediciones de rotativo
            const rotativoTotal = await prisma.rotativoMeasurement.count({
                where: { sessionId: sesion.id }
            });

            const rotativoOn = await prisma.rotativoMeasurement.count({
                where: {
                    sessionId: sesion.id,
                    state: { in: ['1', '2'] }
                }
            });

            console.log(`   Rotativo: ${rotativoTotal} mediciones (${rotativoOn} con ON)`);

            // Verificar segmentos
            const segmentos = await prisma.operational_state_segments.groupBy({
                by: ['clave'],
                where: { sessionId: sesion.id },
                _sum: { durationSeconds: true }
            });

            if (segmentos.length === 0) {
                console.log(`   ❌ NO HAY SEGMENTOS OPERACIONALES`);
                console.log(`   PROBLEMA: generateOperationalSegments() no ejecutado\n`);
            } else {
                console.log(`   ✅ Segmentos: ${segmentos.length} claves`);
                segmentos.forEach(seg => {
                    const minutos = Math.round((seg._sum.durationSeconds || 0) / 60);
                    console.log(`      Clave ${seg.clave}: ${minutos} min`);
                });

                // Calcular % rotativo
                let clave2 = 0, clave3 = 0, clave5 = 0;
                segmentos.forEach(seg => {
                    if (seg.clave === 2) clave2 = seg._sum.durationSeconds || 0;
                    if (seg.clave === 3) clave3 = seg._sum.durationSeconds || 0;
                    if (seg.clave === 5) clave5 = seg._sum.durationSeconds || 0;
                });

                const tiempoConRotativo = clave2 + clave3;
                const tiempoFueraParque = clave2 + clave3 + clave5;
                const porcentaje = tiempoFueraParque > 0 
                    ? (tiempoConRotativo / tiempoFueraParque) * 100 
                    : 0;

                console.log(`      % Rotativo: ${porcentaje.toFixed(1)}%`);
            }

            console.log('');
        }

        // Resumen total
        const sessionIds = sesiones.map(s => s.id);
        
        const segmentosTotal = await prisma.operational_state_segments.groupBy({
            by: ['clave'],
            where: { sessionId: { in: sessionIds } },
            _sum: { durationSeconds: true }
        });

        console.log('📊 RESUMEN TOTAL DEL DÍA 20/11/2025:');
        console.log('======================================');
        
        if (segmentosTotal.length === 0) {
            console.log('❌ NO HAY SEGMENTOS OPERACIONALES');
            console.log('   SOLUCIÓN: Ejecutar generateOperationalSegments() para cada sesión\n');
        } else {
            let clave2 = 0, clave3 = 0, clave5 = 0;
            segmentosTotal.forEach(seg => {
                const minutos = Math.round((seg._sum.durationSeconds || 0) / 60);
                const nombreClave = ['TALLER', 'PARQUE', 'EMERGENCIA', 'INCENDIO', '', 'REGRESO'][seg.clave];
                console.log(`Clave ${seg.clave} (${nombreClave}): ${minutos} min`);

                if (seg.clave === 2) clave2 = seg._sum.durationSeconds || 0;
                if (seg.clave === 3) clave3 = seg._sum.durationSeconds || 0;
                if (seg.clave === 5) clave5 = seg._sum.durationSeconds || 0;
            });

            const tiempoConRotativo = clave2 + clave3;
            const tiempoFueraParque = clave2 + clave3 + clave5;
            const porcentaje = tiempoFueraParque > 0 
                ? (tiempoConRotativo / tiempoFueraParque) * 100 
                : 0;

            console.log(`\n% Rotativo Total: ${porcentaje.toFixed(1)}%`);
            console.log(`Esperado: 51.4%`);

            if (Math.abs(porcentaje - 51.4) < 1) {
                console.log('✅ CORRECTO - Los datos coinciden con el esperado\n');
            } else if (porcentaje === 0) {
                console.log('❌ ERROR - 0% indica problema en segmentos\n');
            } else {
                console.log(`⚠️ DISCREPANCIA - Diferencia de ${Math.abs(porcentaje - 51.4).toFixed(1)}%\n`);
            }
        }

    } catch (error) {
        console.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

verificarDoback024();

