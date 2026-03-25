/**
 * Script para procesar y guardar eventos en BD para todas las sesiones existentes
 */

const { PrismaClient } = require('@prisma/client');
const { eventDetector } = require('./dist/src/services/eventDetector');

const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
async function procesarTodasLasSesiones() {
    logger.info('\n🔥 PROCESANDO Y GUARDANDO EVENTOS PARA TODAS LAS SESIONES\n');
    logger.info('='.repeat(80) + '\n');
    
    try {
        // Obtener todas las sesiones
        const sessions = await prisma.session.findMany({
            where: {
                organizationId: 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26'
            },
            orderBy: { startTime: 'desc' }
        });
        
        logger.info(`📊 Total sesiones encontradas: ${sessions.length}\n`);
        
        let procesadas = 0;
        let errorCount = 0;
        let eventosGuardadosTotal = 0;
        
        for (const session of sessions) {
            try {
                logger.info(`⏳ Procesando sesión ${procesadas + 1}/${sessions.length}: ${session.id.substring(0, 8)}...`);
                
                // Verificar si ya tiene eventos
                const eventosExistentes = await prisma.stabilityEvent.count({
                    where: { session_id: session.id }
                });
                
                if (eventosExistentes > 0) {
                    logger.info(`   ⚠️ Ya tiene ${eventosExistentes} eventos, saltando...`);
                    procesadas++;
                    continue;
                }
                
                // Detectar y guardar eventos
                const result = await eventDetector.detectarYGuardarEventos(session.id);
                
                logger.info(`   ✅ Guardados ${result.guardados} eventos`);
                eventosGuardadosTotal += result.guardados;
                procesadas++;
                
                // Pausa cada 10 sesiones
                if (procesadas % 10 === 0) {
                    logger.info(`\n   📊 Progreso: ${procesadas}/${sessions.length} sesiones procesadas`);
                    logger.info(`   📊 Total eventos guardados: ${eventosGuardadosTotal}\n`);
                    await new Promise(resolve => setTimeout(resolve, 1000));
                }
                
            } catch (error) {
                logger.error(`   ❌ Error procesando sesión ${session.id}: ${error.message}`);
                errorCount++;
            }
        }
        
        logger.info('\n' + '='.repeat(80));
        logger.info('\n✅ PROCESAMIENTO COMPLETADO\n');
        logger.info(`   Sesiones procesadas: ${procesadas}/${sessions.length}`);
        logger.info(`   Eventos guardados: ${eventosGuardadosTotal}`);
        logger.info(`   Errores: ${errorCount}\n`);
        
        // Verificar
        const totalEventosBD = await prisma.stabilityEvent.count();
        logger.info(`📊 Total eventos en BD: ${totalEventosBD}\n`);
        
    } catch (error) {
        logger.error('❌ Error fatal:', error);
    } finally {
        await prisma.$disconnect();
    }
}

procesarTodasLasSesiones();

