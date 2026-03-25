/**
 * Script de testing para el Procesador Unificado de Archivos
 * Usa los archivos reales de backend/data/datosDoback como banco de pruebas
 */

import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import { unifiedFileProcessor } from './src/services/UnifiedFileProcessor';
import { createLogger } from './src/utils/logger';

const logger = createLogger('TestUnifiedProcessor');
const prisma = new PrismaClient();

async function testProcesadorUnificado() {
    try {
        logger.info('🧪 INICIANDO TEST DEL PROCESADOR UNIFICADO\n');
        logger.info('='.repeat(80));

        // 1. Definir archivos de prueba (DOBACK024 del 2025-10-08)
        const basePath = path.join(__dirname, 'data', 'datosDoback', 'CMadrid', 'doback024');

        const archivosTest = [
            {
                nombre: 'ESTABILIDAD_DOBACK024_20251008.txt',
                ruta: path.join(basePath, 'estabilidad', 'ESTABILIDAD_DOBACK024_20251008.txt')
            },
            {
                nombre: 'GPS_DOBACK024_20251008.txt',
                ruta: path.join(basePath, 'GPS', 'GPS_DOBACK024_20251008.txt')
            },
            {
                nombre: 'ROTATIVO_DOBACK024_20251008.txt',
                ruta: path.join(basePath, 'ROTATIVO', 'ROTATIVO_DOBACK024_20251008.txt')
            }
        ];

        // 2. Verificar que los archivos existen
        logger.info('📁 VERIFICANDO ARCHIVOS DE PRUEBA:\n');
        for (const archivo of archivosTest) {
            if (!fs.existsSync(archivo.ruta)) {
                throw new Error(`Archivo no encontrado: ${archivo.ruta}`);
            }

            const stats = fs.statSync(archivo.ruta);
            logger.info(`  ✅ ${archivo.nombre} (${(stats.size / 1024).toFixed(2)} KB)`);
        }

        // 3. Leer archivos como buffers
        logger.info('\n📖 LEYENDO ARCHIVOS...\n');
        const archivos = archivosTest.map(a => ({
            nombre: a.nombre,
            buffer: fs.readFileSync(a.ruta)
        }));

        // 4. Obtener vehículo de prueba
        const vehiculoTest = await prisma.vehicle.findFirst({
            where: { identifier: 'DOBACK024' }
        });

        if (!vehiculoTest) {
            throw new Error('Vehículo DOBACK024 no encontrado en BD');
        }

        logger.info(`  ✅ Vehículo encontrado: ${vehiculoTest.name} (${vehiculoTest.id})\n`);

        // 5. Obtener usuario de prueba
        const usuarioTest = await prisma.user.findFirst({
            where: { email: 'test@bomberosmadrid.es' }
        });

        if (!usuarioTest) {
            throw new Error('Usuario test@bomberosmadrid.es no encontrado');
        }

        logger.info(`  ✅ Usuario encontrado: ${usuarioTest.email}\n`);
        logger.info('='.repeat(80));

        // 6. PROCESAR CON EL SISTEMA UNIFICADO
        logger.info('\n🚀 PROCESANDO ARCHIVOS CON SISTEMA UNIFICADO...\n');

        const inicio = Date.now();

        const resultado = await unifiedFileProcessor.procesarArchivos(
            archivos,
            usuarioTest.organizationId || 'default-org',
            usuarioTest.id
        );

        const duracion = Date.now() - inicio;

        logger.info('='.repeat(80));
        logger.info('📊 RESULTADOS:\n');

        logger.info(`✅ Sesiones creadas: ${resultado.sesionesCreadas}`);
        logger.info(`✅ Archivos válidos: ${resultado.archivosValidos}`);
        logger.info(`⚠️  Archivos con problemas: ${resultado.archivosConProblemas}`);
        logger.info(`⏱️  Duración: ${duracion}ms\n`);

        logger.info('📈 ESTADÍSTICAS:\n');
        logger.info(`  GPS válidas: ${resultado.estadisticas.gpsValido}`);
        logger.info(`  GPS sin señal: ${resultado.estadisticas.gpsSinSenal}`);
        logger.info(`  GPS interpoladas: ${resultado.estadisticas.gpsInterpolado}`);
        logger.info(`  ESTABILIDAD válidas: ${resultado.estadisticas.estabilidadValida}`);
        logger.info(`  ROTATIVO válidas: ${resultado.estadisticas.rotativoValido}\n`);

        if (resultado.problemas.length > 0) {
            logger.info(`⚠️  PROBLEMAS DETECTADOS (${resultado.problemas.length}):\n`);
            resultado.problemas.slice(0, 10).forEach(p => {
                logger.info(`  [${p.gravedad}] ${p.tipo}: ${p.descripcion}`);
            });
            if (resultado.problemas.length > 10) {
                logger.info(`  ... y ${resultado.problemas.length - 10} más`);
            }
            logger.info();
        }

        // 7. VERIFICAR SESIONES CREADAS
        if (resultado.sessionIds.length > 0) {
            logger.info('='.repeat(80));
            logger.info('🔍 VERIFICANDO SESIONES CREADAS:\n');

            for (const sessionId of resultado.sessionIds) {
                // Obtener conteos separadamente
                const [gpsCount, estabilidadCount, rotativoCount] = await Promise.all([
                    prisma.gpsMeasurement.count({ where: { sessionId } }),
                    prisma.stabilityMeasurement.count({ where: { sessionId } }),
                    prisma.rotativoMeasurement.count({ where: { sessionId } })
                ]);

                const sesion = await prisma.session.findUnique({
                    where: { id: sessionId }
                });

                const vehiculo = await prisma.vehicle.findUnique({
                    where: { id: sesion?.vehicleId }
                });

                const calidad = await prisma.dataQualityMetrics.findUnique({
                    where: { sessionId }
                });

                if (sesion && vehiculo) {
                    logger.info(`📋 Sesión: ${sesion.id}`);
                    logger.info(`   Vehículo: ${vehiculo.name}`);
                    logger.info(`   Inicio: ${sesion.startTime.toISOString()}`);
                    logger.info(`   Fin: ${sesion.endTime?.toISOString() || 'N/A'}`);
                    logger.info(`   GPS: ${gpsCount} mediciones`);
                    logger.info(`   ESTABILIDAD: ${estabilidadCount} mediciones`);
                    logger.info(`   ROTATIVO: ${rotativoCount} mediciones`);

                    if (calidad) {
                        logger.info(`   Calidad GPS: ${calidad.porcentajeGPSValido.toFixed(2)}%`);
                    }

                    logger.info();
                }
            }
        }

        logger.info('='.repeat(80));
        logger.info('✅ TEST COMPLETADO EXITOSAMENTE\n');

    } catch (error: any) {
        logger.error('\n❌ ERROR EN TEST:', error.message);
        logger.error(error.stack);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar test
testProcesadorUnificado();

