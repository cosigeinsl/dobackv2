/**
 * Procesar TODAS las sesiones creadas para detectar eventos
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
async function procesarTodasLasSesiones() {
    try {
        logger.info('\n🔄 PROCESANDO TODAS LAS SESIONES - FASE 3\n');
        logger.info('='.repeat(80) + '\n');
        
        // 1. Obtener todas las sesiones de DOBACK024 del día 08/10
        const sesiones = await prisma.session.findMany({
            where: {
                vehicleId: '14b9febb-ca73-4130-a88d-e4d73ed6501a',
                startTime: {
                    gte: new Date('2025-10-08T00:00:00Z'),
                    lte: new Date('2025-10-08T23:59:59Z')
                }
            },
            orderBy: { startTime: 'asc' }
        });
        
        logger.info(`📋 Sesiones encontradas: ${sesiones.length}\n`);
        
        // Importar detector
        const { eventDetectorWithGPS } = require('./dist/services/EventDetectorWithGPS');
        
        let totalEventos = 0;
        let totalGraves = 0;
        let totalModerados = 0;
        let totalLeves = 0;
        let sesionesConEventos = 0;
        
        const inicio = Date.now();
        
        for (let i = 0; i < sesiones.length; i++) {
            const sesion = sesiones[i];
            
            logger.info(`[${i + 1}/${sesiones.length}] Procesando ${sesion.id.substring(0, 8)}...`);
            
            // Verificar si tiene ESTABILIDAD
            const estCount = await prisma.stabilityMeasurement.count({
                where: { sessionId: sesion.id }
            });
            
            if (estCount === 0) {
                logger.info(`   ⏭️  Sin datos ESTABILIDAD, saltando\n`);
                continue;
            }
            
            // Detectar eventos
            const resultado = await eventDetectorWithGPS.detectarYGuardarEventos(sesion.id);
            
            logger.info(`   ✅ ${resultado.guardados} eventos guardados`);
            
            if (resultado.guardados > 0) {
                sesionesConEventos++;
                totalEventos += resultado.guardados;
                
                // Contar por severidad
                const eventos = await prisma.stabilityEvent.findMany({
                    where: { session_id: sesion.id },
                    select: { severity: true }
                });
                
                totalGraves += eventos.filter(e => e.severity === 'GRAVE').length;
                totalModerados += eventos.filter(e => e.severity === 'MODERADA').length;
                totalLeves += eventos.filter(e => e.severity === 'LEVE').length;
            }
            
            logger.info();
        }
        
        const duracion = Date.now() - inicio;
        
        logger.info('='.repeat(80));
        logger.info('📊 RESUMEN FINAL\n');
        
        logger.info(`Total sesiones procesadas: ${sesiones.length}`);
        logger.info(`Sesiones con eventos: ${sesionesConEventos}`);
        logger.info(`Total eventos detectados: ${totalEventos.toLocaleString()}\n`);
        
        logger.info('Distribución por severidad:');
        logger.info(`  GRAVE (SI < 0.20): ${totalGraves}`);
        logger.info(`  MODERADA (0.20-0.35): ${totalModerados}`);
        logger.info(`  LEVE (0.35-0.50): ${totalLeves}\n`);
        
        logger.info(`Tiempo total: ${(duracion / 1000).toFixed(2)}s`);
        logger.info(`Promedio por sesión: ${(duracion / sesiones.length).toFixed(0)}ms\n`);
        
        logger.info('='.repeat(80));
        logger.info('✅ PROCESAMIENTO COMPLETO\n');
        
    } catch (error) {
        logger.error('\n❌ ERROR:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

procesarTodasLasSesiones();

