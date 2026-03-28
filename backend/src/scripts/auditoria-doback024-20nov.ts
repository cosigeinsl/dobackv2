/**
 * Auditoría Completa: DOBACK024 - 20/11/2025
 * 
 * Este script verifica todo el flujo de datos desde archivos raw hasta KPIs
 * para identificar por qué la ingesta automática muestra 0% rotativo
 * mientras que la subida manual muestra 51.4%
 */

import { PrismaClient } from '@prisma/client';
import { createLogger } from '../utils/logger';

const prisma = new PrismaClient();
const logger = createLogger('Auditoria-DOBACK024');

interface AuditoriaResult {
    fase: string;
    resultado: string;
    datos: unknown;
    problemas: string[];
}

async function auditarDoback024() {
    const resultados: AuditoriaResult[] = [];
    
    try {
        logger.info('========================================');
        logger.info('AUDITORÍA DOBACK024 - 20/11/2025');
        logger.info('========================================\n');

        // FASE 1: Buscar vehículo
        logger.info('FASE 1: Buscar vehículo DOBACK024...');
        const vehiculo = await prisma.vehicle.findFirst({
            where: {
                OR: [
                    { identifier: 'DOBACK024' },
                    { name: { contains: '0696MXZ' } }
                ]
            }
        });

        if (!vehiculo) {
            logger.error('❌ Vehículo DOBACK024 no encontrado en la base de datos');
            return;
        }

        logger.info(`✅ Vehículo encontrado: ${vehiculo.identifier} (${vehiculo.name})`);
        logger.info(`   ID: ${vehiculo.id}`);
        logger.info(`   OrganizationId: ${vehiculo.organizationId}\n`);

        resultados.push({
            fase: 'Búsqueda de vehículo',
            resultado: 'OK',
            datos: {
                id: vehiculo.id,
                identifier: vehiculo.identifier,
                name: vehiculo.name
            },
            problemas: []
        });

        // FASE 2: Buscar sesiones del 20/11/2025
        logger.info('FASE 2: Buscar sesiones del 20/11/2025...');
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

        logger.info(`✅ Encontradas ${sesiones.length} sesiones para el 20/11/2025\n`);
        
        if (sesiones.length === 0) {
            logger.error('❌ NO HAY SESIONES PARA EL 20/11/2025');
            logger.error('   Los archivos NO han sido procesados o están en otra fecha');
            resultados.push({
                fase: 'Búsqueda de sesiones',
                resultado: 'ERROR',
                datos: { count: 0 },
                problemas: ['No hay sesiones para el 20/11/2025 - archivos no procesados']
            });
            return;
        }

        sesiones.forEach((sesion, index) => {
            const duracion = (sesion.endTime.getTime() - sesion.startTime.getTime()) / 60000;
            logger.info(`Sesión ${index + 1}:`);
            logger.info(`   ID: ${sesion.id}`);
            logger.info(`   Inicio: ${sesion.startTime.toISOString()}`);
            logger.info(`   Fin: ${sesion.endTime.toISOString()}`);
            logger.info(`   Duración: ${Math.round(duracion)} minutos`);
            logger.info(`   Status: ${sesion.status}\n`);
        });

        const sessionIds = sesiones.map(s => s.id);

        // FASE 3: Verificar mediciones de ROTATIVO
        logger.info('FASE 3: Verificar mediciones de ROTATIVO...');
        const rotativoData = await prisma.rotativoMeasurement.groupBy({
            by: ['state'],
            where: { sessionId: { in: sessionIds } },
            _count: true
        });

        const totalRotativo = await prisma.rotativoMeasurement.count({
            where: { sessionId: { in: sessionIds } }
        });

        const rotativoOn = rotativoData
            .filter(r => r.state === '1' || r.state === '2')
            .reduce((sum, r) => sum + r._count, 0);

        const rotativoOff = rotativoData
            .filter(r => r.state === '0')
            .reduce((sum, r) => sum + r._count, 0);

        logger.info(`Total mediciones ROTATIVO: ${totalRotativo}`);
        logger.info(`   Rotativo ON (1 o 2): ${rotativoOn} (${((rotativoOn/totalRotativo)*100).toFixed(1)}%)`);
        logger.info(`   Rotativo OFF (0): ${rotativoOff} (${((rotativoOff/totalRotativo)*100).toFixed(1)}%)\n`);

        const problemasRotativo = [];
        if (totalRotativo === 0) {
            problemasRotativo.push('NO HAY MEDICIONES DE ROTATIVO en la BD');
        }
        if (rotativoOn === 0 && totalRotativo > 0) {
            problemasRotativo.push('Rotativo siempre en estado 0 - posible error de parsing');
        }

        resultados.push({
            fase: 'Mediciones de Rotativo',
            resultado: problemasRotativo.length > 0 ? 'WARNING' : 'OK',
            datos: {
                total: totalRotativo,
                on: rotativoOn,
                off: rotativoOff,
                porcentajeOn: ((rotativoOn/totalRotativo)*100).toFixed(1)
            },
            problemas: problemasRotativo
        });

        // FASE 4: Verificar segmentos operacionales
        logger.info('FASE 4: Verificar segmentos operacionales...');
        const segmentos = await prisma.operationalStateSegment.groupBy({
            by: ['clave'],
            where: { sessionId: { in: sessionIds } },
            _sum: { durationSeconds: true },
            _count: true
        });

        if (segmentos.length === 0) {
            logger.error('❌ NO HAY SEGMENTOS OPERACIONALES');
            logger.error('   generateOperationalSegments() NO se ejecutó');
            resultados.push({
                fase: 'Segmentos operacionales',
                resultado: 'ERROR',
                datos: {},
                problemas: ['NO HAY SEGMENTOS - generateOperationalSegments() no ejecutado']
            });
        } else {
            logger.info(`✅ Encontrados ${segmentos.length} tipos de claves operacionales:\n`);
            
            let clave2Seg = 0, clave3Seg = 0, clave5Seg = 0;
            
            segmentos.forEach(seg => {
                const minutos = (seg._sum.durationSeconds || 0) / 60;
                logger.info(`Clave ${seg.clave}:`);
                logger.info(`   Segmentos: ${seg._count}`);
                logger.info(`   Duración total: ${Math.round(minutos)} minutos (${seg._sum.durationSeconds}s)\n`);

                if (seg.clave === 2) clave2Seg = seg._sum.durationSeconds || 0;
                if (seg.clave === 3) clave3Seg = seg._sum.durationSeconds || 0;
                if (seg.clave === 5) clave5Seg = seg._sum.durationSeconds || 0;
            });

            // Calcular porcentaje rotativo
            const tiempoConRotativo = clave2Seg + clave3Seg;
            const tiempoFueraParque = clave2Seg + clave3Seg + clave5Seg;
            const porcentajeRotativo = tiempoFueraParque > 0 
                ? (tiempoConRotativo / tiempoFueraParque) * 100 
                : 0;

            logger.info('CÁLCULO DE % ROTATIVO:');
            logger.info(`   Tiempo con rotativo (Clave 2 + 3): ${Math.round(tiempoConRotativo/60)} min (${tiempoConRotativo}s)`);
            logger.info(`   Tiempo fuera parque (Clave 2 + 3 + 5): ${Math.round(tiempoFueraParque/60)} min (${tiempoFueraParque}s)`);
            logger.info(`   % Rotativo: ${porcentajeRotativo.toFixed(1)}%\n`);

            const problemasSegmentos = [];
            if (porcentajeRotativo === 0 && rotativoOn > 0) {
                problemasSegmentos.push('Hay mediciones de rotativo ON pero 0% en segmentos - error en OperationalKeyCalculator');
            }
            if (Math.abs(porcentajeRotativo - 51.4) > 5 && rotativoOn > 0) {
                problemasSegmentos.push(`Porcentaje calculado (${porcentajeRotativo.toFixed(1)}%) difiere del esperado (51.4%)`);
            }

            resultados.push({
                fase: 'Segmentos operacionales',
                resultado: problemasSegmentos.length > 0 ? 'WARNING' : 'OK',
                datos: {
                    clave2Min: Math.round(clave2Seg/60),
                    clave3Min: Math.round(clave3Seg/60),
                    clave5Min: Math.round(clave5Seg/60),
                    porcentajeRotativo: porcentajeRotativo.toFixed(1)
                },
                problemas: problemasSegmentos
            });
        }

        // FASE 5: Verificar GPS
        logger.info('FASE 5: Verificar mediciones GPS...');
        const gpsCount = await prisma.gpsMeasurement.count({
            where: { sessionId: { in: sessionIds } }
        });

        const gpsValido = await prisma.gpsMeasurement.count({
            where: {
                sessionId: { in: sessionIds },
                latitude: { not: null },
                longitude: { not: null }
            }
        });

        logger.info(`Total mediciones GPS: ${gpsCount}`);
        logger.info(`   Con coordenadas: ${gpsValido} (${((gpsValido/gpsCount)*100).toFixed(1)}%)\n`);

        resultados.push({
            fase: 'Mediciones GPS',
            resultado: gpsValido > 0 ? 'OK' : 'ERROR',
            datos: {
                total: gpsCount,
                validas: gpsValido
            },
            problemas: gpsValido === 0 ? ['No hay GPS con coordenadas válidas'] : []
        });

        // FASE 6: Verificar eventos de estabilidad
        logger.info('FASE 6: Verificar eventos de estabilidad...');
        const eventos = await prisma.stability_events.groupBy({
            by: ['severity'],
            where: { sessionId: { in: sessionIds } },
            _count: true
        });

        logger.info(`Total eventos: ${eventos.reduce((sum, e) => sum + e._count, 0)}`);
        eventos.forEach(evento => {
            logger.info(`   ${evento.severity}: ${evento._count}`);
        });
        logger.info('');

        // RESUMEN FINAL
        logger.info('========================================');
        logger.info('RESUMEN DE AUDITORÍA');
        logger.info('========================================\n');

        resultados.forEach((resultado, index) => {
            const icono = resultado.resultado === 'OK' ? '✅' : 
                         resultado.resultado === 'WARNING' ? '⚠️' : '❌';
            logger.info(`${icono} ${resultado.fase}: ${resultado.resultado}`);
            if (resultado.problemas.length > 0) {
                resultado.problemas.forEach(p => logger.error(`   - ${p}`));
            }
        });

        logger.info('\n========================================');
        logger.info('DIAGNÓSTICO FINAL');
        logger.info('========================================\n');

        const hayProblemas = resultados.some(r => r.problemas.length > 0);

        if (!hayProblemas) {
            logger.info('✅ TODO CORRECTO - Los datos están bien procesados');
        } else {
            logger.error('❌ SE ENCONTRARON PROBLEMAS:');
            resultados
                .filter(r => r.problemas.length > 0)
                .forEach(r => {
                    logger.error(`\n${r.fase}:`);
                    r.problemas.forEach(p => logger.error(`   - ${p}`));
                });
        }

    } catch (error) {
        logger.error('Error en auditoría:', error);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar auditoría
auditarDoback024().catch((err) => logger.error(err));

