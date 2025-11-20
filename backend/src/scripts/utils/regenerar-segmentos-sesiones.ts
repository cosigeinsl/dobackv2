/**
 * 🔄 REGENERAR SEGMENTOS OPERACIONALES
 * 
 * Regenera segmentos operacionales para sesiones que tienen GPS pero no tienen segmentos
 * 
 * Ejecutar: npx ts-node --esm backend/src/scripts/utils/regenerar-segmentos-sesiones.ts [sessionId?]
 */

import { PrismaClient } from '@prisma/client';
import { generateOperationalSegments } from '../../services/OperationalKeyCalculator';
import { createLogger } from '../../utils/logger';

const prisma = new PrismaClient();
const logger = createLogger('RegenerarSegmentos');

async function regenerarSegmentos(sessionId?: string) {
    try {
        let sessionsToProcess: Array<{ id: string; vehicleId: string; startTime: Date }> = [];

        if (sessionId) {
            // Regenerar una sesión específica
            const session = await prisma.session.findUnique({
                where: { id: sessionId },
                select: { id: true, vehicleId: true, startTime: true }
            });

            if (!session) {
                logger.error(`Sesión ${sessionId} no encontrada`);
                return;
            }

            sessionsToProcess = [session];
        } else {
            // Encontrar todas las sesiones con GPS pero sin segmentos
            const sessions = await prisma.$queryRaw<Array<{
                id: string;
                vehicleId: string;
                startTime: Date;
                gpsCount: bigint;
                segmentsCount: bigint;
            }>>`
                SELECT 
                    s.id,
                    s."vehicleId",
                    s."startTime",
                    COUNT(DISTINCT g.id) as "gpsCount",
                    COUNT(DISTINCT seg.id) as "segmentsCount"
                FROM "Session" s
                LEFT JOIN "GpsMeasurement" g ON g."sessionId" = s.id
                LEFT JOIN operational_state_segments seg ON seg."sessionId" = s.id
                WHERE g.id IS NOT NULL
                GROUP BY s.id, s."vehicleId", s."startTime"
                HAVING COUNT(DISTINCT g.id) > 0 AND COUNT(DISTINCT seg.id) = 0
                ORDER BY s."startTime" DESC
                LIMIT 100
            `;

            sessionsToProcess = sessions.map(s => ({
                id: s.id,
                vehicleId: s.vehicleId,
                startTime: s.startTime
            }));

            logger.info(`Encontradas ${sessionsToProcess.length} sesiones sin segmentos`);
        }

        let successCount = 0;
        let errorCount = 0;

        for (const session of sessionsToProcess) {
            try {
                logger.info(`Regenerando segmentos para sesión ${session.id}...`);
                
                // Eliminar segmentos existentes si los hay
                await prisma.$executeRaw`
                    DELETE FROM operational_state_segments
                    WHERE "sessionId" = ${session.id}
                `;

                // Regenerar segmentos
                const segments = await generateOperationalSegments(session.id);
                
                logger.info(`✅ ${segments.length} segmentos generados para sesión ${session.id}`);
                successCount++;
            } catch (error: any) {
                logger.error(`❌ Error regenerando segmentos para sesión ${session.id}:`, error);
                errorCount++;
            }
        }

        logger.info(`\n📊 Resumen:`);
        logger.info(`  ✅ Exitosas: ${successCount}`);
        logger.info(`  ❌ Errores: ${errorCount}`);
        logger.info(`  📝 Total: ${sessionsToProcess.length}`);

    } catch (error: any) {
        logger.error('Error general:', error);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar
const sessionId = process.argv[2];
regenerarSegmentos(sessionId).catch(console.error);

