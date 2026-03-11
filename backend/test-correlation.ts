/**
 * Test de Correlación de Datos
 * Verifica que GPS, ESTABILIDAD y ROTATIVO se correlacionan correctamente
 */

import { PrismaClient } from '@prisma/client';
import { dataCorrelationService } from './src/services/DataCorrelationService';
import { createLogger } from './src/utils/logger';

const logger = createLogger('TestCorrelation');
const prisma = new PrismaClient();

async function testCorrelacion() {
    try {
        logger.info('🧪 TEST DE CORRELACIÓN DE DATOS\n');
        logger.info('='.repeat(80));

        // 1. Obtener una sesión reciente con datos
        const sesion = await prisma.session.findFirst({
            where: {
                vehicleId: '14b9febb-ca73-4130-a88d-e4d73ed6501a' // DOBACK024
            },
            orderBy: { startTime: 'desc' },
            include: {
                vehicle: true
            }
        });

        if (!sesion) {
            throw new Error('No se encontró ninguna sesión para probar');
        }

        logger.info(`\n📋 Sesión de prueba: ${sesion.id}`);
        logger.info(`   Vehículo: ${sesion.vehicle.name}`);
        logger.info(`   Inicio: ${sesion.startTime.toISOString()}\n`);

        // 2. Obtener conteos antes de correlacionar
        const [gpsCount, estabilidadCount, rotativoCount] = await Promise.all([
            prisma.gpsMeasurement.count({ where: { sessionId: sesion.id } }),
            prisma.stabilityMeasurement.count({ where: { sessionId: sesion.id } }),
            prisma.rotativoMeasurement.count({ where: { sessionId: sesion.id } })
        ]);

        logger.info('📊 DATOS EN BD:');
        logger.info(`   GPS: ${gpsCount} mediciones`);
        logger.info(`   ESTABILIDAD: ${estabilidadCount} mediciones`);
        logger.info(`   ROTATIVO: ${rotativoCount} mediciones\n`);

        // 3. Correlacionar datos
        logger.info('🔄 CORRELACIONANDO DATOS...\n');

        const inicio = Date.now();
        const resultado = await dataCorrelationService.correlacionarSesion(sesion.id);
        const duracion = Date.now() - inicio;

        logger.info('='.repeat(80));
        logger.info('✅ CORRELACIÓN COMPLETADA\n');

        logger.info(`📊 ESTADÍSTICAS:`);
        logger.info(`   Puntos GPS totales: ${resultado.estadisticas.puntosGPS}`);
        logger.info(`   GPS válidos (fix=1): ${resultado.estadisticas.puntosGPSValidos}`);
        logger.info(`   Muestras ESTABILIDAD: ${resultado.estadisticas.muestrasEstabilidad}`);
        logger.info(`   Cambios ROTATIVO: ${resultado.estadisticas.cambiosRotativo}`);
        logger.info(`   Correlaciones GPS↔ROTATIVO: ${resultado.estadisticas.correlacionesGPSRotativo}`);
        logger.info(`   Correlaciones ESTABILIDAD↔GPS: ${resultado.estadisticas.correlacionesEstabilidadGPS}`);
        logger.info(`   Duración: ${duracion}ms\n`);

        // 4. Verificar correlación GPS con Rotativo
        logger.info('='.repeat(80));
        logger.info('🔍 VERIFICANDO GPS CON ROTATIVO:\n');

        const puntosConRotativo = resultado.gpsConRotativo.filter(p => p.rotativoOn);
        logger.info(`   Total puntos GPS: ${resultado.gpsConRotativo.length}`);
        logger.info(`   Puntos con rotativo ON: ${puntosConRotativo.length}`);
        logger.info(`   Puntos con rotativo OFF: ${resultado.gpsConRotativo.length - puntosConRotativo.length}\n`);

        if (puntosConRotativo.length > 0) {
            const ejemplo = puntosConRotativo[0];
            logger.info(`   Ejemplo con rotativo ON:`);
            logger.info(`     Timestamp: ${ejemplo.timestamp.toISOString()}`);
            logger.info(`     Coordenadas: ${ejemplo.latitude.toFixed(6)}, ${ejemplo.longitude.toFixed(6)}`);
            logger.info(`     Velocidad: ${ejemplo.speed.toFixed(2)} km/h\n`);
        }

        // 5. Verificar correlación Estabilidad con GPS
        logger.info('='.repeat(80));
        logger.info('🔍 VERIFICANDO ESTABILIDAD CON GPS:\n');

        const estabilidadConCoords = resultado.estabilidadConGPS.filter(e => e.lat !== 0 && e.lon !== 0);
        logger.info(`   Total muestras ESTABILIDAD: ${resultado.estabilidadConGPS.length}`);
        logger.info(`   Con coordenadas GPS: ${estabilidadConCoords.length}`);
        logger.info(`   Sin coordenadas: ${resultado.estabilidadConGPS.length - estabilidadConCoords.length}`);
        logger.info(`   % con GPS: ${(estabilidadConCoords.length / resultado.estabilidadConGPS.length * 100).toFixed(2)}%\n`);

        if (estabilidadConCoords.length > 0) {
            const ejemplo = estabilidadConCoords[0];
            logger.info(`   Ejemplo con GPS:`);
            logger.info(`     Timestamp: ${ejemplo.timestamp.toISOString()}`);
            logger.info(`     SI: ${ejemplo.si}`);
            logger.info(`     Coordenadas: ${ejemplo.lat.toFixed(6)}, ${ejemplo.lon.toFixed(6)}`);
            logger.info(`     Velocidad: ${ejemplo.speed.toFixed(2)} km/h\n`);
        }

        // 6. Verificar eventos de estabilidad baja
        const eventosPotenciales = resultado.estabilidadConGPS.filter(e => e.si < 0.50);
        logger.info('='.repeat(80));
        logger.info('⚠️  EVENTOS POTENCIALES (SI < 0.50):\n');
        logger.info(`   Total con SI < 0.50: ${eventosPotenciales.length}`);
        logger.info(`   % del total: ${(eventosPotenciales.length / resultado.estabilidadConGPS.length * 100).toFixed(4)}%\n`);

        if (eventosPotenciales.length > 0) {
            // Agrupar por severidad
            const graves = eventosPotenciales.filter(e => e.si < 0.20).length;
            const moderados = eventosPotenciales.filter(e => e.si >= 0.20 && e.si < 0.35).length;
            const leves = eventosPotenciales.filter(e => e.si >= 0.35 && e.si < 0.50).length;

            logger.info(`   Distribución:`);
            logger.info(`     GRAVES (SI < 0.20): ${graves}`);
            logger.info(`     MODERADOS (0.20 ≤ SI < 0.35): ${moderados}`);
            logger.info(`     LEVES (0.35 ≤ SI < 0.50): ${leves}\n`);
        }

        logger.info('='.repeat(80));
        logger.info('✅ TEST DE CORRELACIÓN COMPLETADO\n');

    } catch (error: any) {
        logger.error('\n❌ ERROR EN TEST:', error.message);
        logger.error(error.stack);
    } finally {
        await prisma.$disconnect();
    }
}

testCorrelacion();

