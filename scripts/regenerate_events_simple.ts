/**
 * Script simplificado para regenerar eventos usando la API directamente
 * Evita problemas de imports de módulos
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

async function regenerateEventsSimple(limit?: number) {
    logger.info('🔄 Regenerando eventos con detección frontal (método simplificado)...\n');

    try {
        await prisma.$connect();
        logger.info('✅ Conectado a base de datos\n');

        // Obtener sesiones con eventos existentes
        let query = `
            SELECT DISTINCT s.id, s."startTime", s."vehicleId", s."organizationId"
            FROM "Session" s
            INNER JOIN stability_events e ON e.session_id = s.id
            ORDER BY s."startTime" DESC
        `;
        
        if (limit) {
            query += ` LIMIT ${limit}`;
        }

        const sessions = await prisma.$queryRawUnsafe<Array<{
            id: string;
            startTime: Date;
            vehicleId: string;
            organizationId: string;
        }>>(query);

        logger.info(`📊 Sesiones encontradas: ${sessions.length}\n`);

        if (sessions.length === 0) {
            logger.info('ℹ️ No hay sesiones con eventos para regenerar');
            return;
        }

        // Usar import dinámico con ruta absoluta
        const backendPath = process.cwd().replace(/\\/g, '/');
        const { EventDetectorWithGPS } = await import(`${backendPath}/backend/src/services/EventDetectorWithGPS.ts`);
        const detector = new EventDetectorWithGPS();

        let processed = 0;
        let totalEvents = 0;
        let frontalEvents = 0;
        let errors = 0;

        for (let i = 0; i < sessions.length; i++) {
            const session = sessions[i];
            const progress = `[${i + 1}/${sessions.length}]`;

            try {
                // Eliminar eventos existentes
                await prisma.stability_events.deleteMany({
                    where: { session_id: session.id }
                });

                // Regenerar eventos
                const resultado = await detector.detectarYGuardarEventos(session.id);

                // Contar eventos frontales
                const frontalCount = await prisma.stability_events.count({
                    where: {
                        session_id: session.id,
                        type: { contains: 'FRONTAL' }
                    }
                });

                totalEvents += resultado.guardados;
                frontalEvents += frontalCount;

                if (resultado.guardados > 0) {
                    logger.info(`${progress} ✅ Sesión ${session.id.substring(0, 8)}...: ${resultado.guardados} eventos (${frontalCount} frontales)`);
                }

                processed++;

                // Mostrar progreso cada 5 sesiones
                if (processed % 5 === 0) {
                    logger.info(`   Progreso: ${processed}/${sessions.length} sesiones procesadas`);
                }

            } catch (error: any) {
                errors++;
                logger.error(`${progress} ❌ Error en sesión ${session.id.substring(0, 8)}...: ${error.message}`);
            }
        }

        logger.info('\n📊 Resumen:');
        logger.info(`   Sesiones procesadas: ${processed}`);
        logger.info(`   Errores: ${errors}`);
        logger.info(`   Total eventos generados: ${totalEvents}`);
        logger.info(`   Eventos frontales detectados: ${frontalEvents}`);

        // Estadísticas finales
        const finalStats = await prisma.$queryRaw<Array<{
            total: bigint;
            frontales: bigint;
            vuelco_frontal_critico: bigint;
            riesgo_vuelco_frontal: bigint;
        }>>`
            SELECT 
                COUNT(*) as total,
                COUNT(CASE WHEN type LIKE '%FRONTAL%' THEN 1 END) as frontales,
                COUNT(CASE WHEN type LIKE '%VUELCO_FRONTAL_CRITICO%' THEN 1 END) as vuelco_frontal_critico,
                COUNT(CASE WHEN type LIKE '%RIESGO_VUELCO_FRONTAL%' THEN 1 END) as riesgo_vuelco_frontal
            FROM stability_events;
        `;

        if (finalStats.length > 0) {
            const stats = finalStats[0];
            logger.info('\n📈 Estadísticas globales de eventos:');
            logger.info(`   Total eventos: ${Number(stats.total).toLocaleString()}`);
            logger.info(`   Eventos frontales: ${Number(stats.frontales).toLocaleString()}`);
            logger.info(`   - VUELCO_FRONTAL_CRITICO: ${Number(stats.vuelco_frontal_critico).toLocaleString()}`);
            logger.info(`   - RIESGO_VUELCO_FRONTAL: ${Number(stats.riesgo_vuelco_frontal).toLocaleString()}`);
        }

        logger.info('\n✅ Regeneración completada');

    } catch (error: any) {
        logger.error('❌ Error durante regeneración:', error.message);
        logger.error(error);
    } finally {
        await prisma.$disconnect();
        logger.info('\n✅ Desconectado de base de datos');
        process.exit(0);
    }
}

// Parsear argumentos
const args = process.argv.slice(2);
const limitArg = args.find(arg => arg.startsWith('--limit='));
const limit = limitArg ? parseInt(limitArg.split('=')[1]) : undefined;

regenerateEventsSimple(limit).catch((err) => logger.error(err));
