/**
 * Script de Migración: Recalcular turn_direction con nueva lógica (roll como prioridad)
 * 
 * Recalcula turn_direction para eventos existentes usando la nueva lógica:
 * - Prioridad 1: roll si disponible y > 5°
 * - Prioridad 2: ax si roll no disponible o < 5°
 * 
 * Uso: npx ts-node scripts/migrate_turn_direction.ts
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

// Umbrales (de unitsConfig.ts)
const MIN_TURN_MS2 = 0.5;  // m/s²
const MIN_FRONTAL_MS2 = 2.0;  // m/s²
const MIN_ROLL_DEG = 5;  // grados

async function migrateTurnDirection() {
    logger.info('🔄 Recalculando turn_direction con nueva lógica (roll como prioridad)...\n');

    try {
        await prisma.$connect();
        logger.info('✅ Conectado a base de datos\n');

        // Obtener eventos que necesitan actualización
        const eventsToUpdate = await prisma.$queryRaw<Array<{
            id: string;
            ax_details: number | null;
            roll_details: number | null;
            ay_details: number | null;
        }>>`
            SELECT 
                id,
                (details->>'ax')::FLOAT as ax_details,
                (details->>'roll')::FLOAT as roll_details,
                (details->>'ay')::FLOAT as ay_details
            FROM stability_events
            WHERE details IS NOT NULL 
                AND details ? 'ax'
            ORDER BY timestamp DESC
            LIMIT 10000;
        `;

        logger.info(`📊 Encontrados ${eventsToUpdate.length} eventos para actualizar\n`);

        let updated = 0;
        let withRoll = 0;
        let withAxFallback = 0;
        let frontal = 0;
        let recto = 0;

        for (const event of eventsToUpdate) {
            if (event.ax_details === null) continue;

            const ax = event.ax_details;
            const roll = event.roll_details;
            const ay = event.ay_details ?? 0;
            const ayAbs = Math.abs(ay);

            let turnDirection: 'derecha' | 'izquierda' | 'frontal' | 'recto' = 'recto';

            // Prioridad 1: Usar roll si está disponible y significativo (>5°)
            if (roll !== null && !isNaN(roll)) {
                const rollAbs = Math.abs(roll);
                if (rollAbs > MIN_ROLL_DEG) {
                    turnDirection = roll > 0 ? 'derecha' : 'izquierda';
                    withRoll++;
                }
            }

            // Prioridad 2: Fallback a ax si roll no disponible o muy pequeño
            if (turnDirection === 'recto') {
                const axAbs = Math.abs(ax);
                if (axAbs > MIN_TURN_MS2) {
                    turnDirection = ax > 0 ? 'derecha' : 'izquierda';
                    withAxFallback++;
                }
            }

            // Prioridad 3: Movimiento frontal
            if (turnDirection === 'recto') {
                const axAbs = Math.abs(ax);
                if (ayAbs > MIN_FRONTAL_MS2 && axAbs <= MIN_TURN_MS2) {
                    turnDirection = 'frontal';
                    frontal++;
                } else {
                    recto++;
                }
            }

            // Actualizar evento (Prisma usa camelCase)
            await prisma.stability_events.update({
                where: { id: event.id },
                data: {
                    turnDirection: turnDirection,
                    lateralAccel: ax,
                    longitudinalAccel: ay,
                    verticalAccel: event.ay_details !== null ? (event as any).az_details ?? null : null
                }
            });

            updated++;
        }

        logger.info('📊 Estadísticas de migración:');
        logger.info(`   Total actualizados: ${updated}`);
        logger.info(`   Usando roll: ${withRoll} (${((withRoll / updated) * 100).toFixed(1)}%)`);
        logger.info(`   Usando ax (fallback): ${withAxFallback} (${((withAxFallback / updated) * 100).toFixed(1)}%)`);
        logger.info(`   Frontal: ${frontal} (${((frontal / updated) * 100).toFixed(1)}%)`);
        logger.info(`   Recto: ${recto} (${((recto / updated) * 100).toFixed(1)}%)\n`);

        // Verificar distribución final
        const distribution = await prisma.$queryRaw<Array<{
            turn_direction: string;
            count: bigint;
        }>>`
            SELECT turn_direction, COUNT(*) as count
            FROM stability_events
            WHERE turn_direction IS NOT NULL
            GROUP BY turn_direction
            ORDER BY count DESC;
        `;

        logger.info('📊 Distribución final de turn_direction:');
        distribution.forEach(d => {
            logger.info(`   ${d.turn_direction}: ${d.count}`);
        });

    } catch (error: any) {
        logger.error('❌ Error:', error.message);
        logger.error(error);
    } finally {
        await prisma.$disconnect();
        logger.info('\n✅ Desconectado de base de datos');
        process.exit(0);
    }
}

// Ejecutar
migrateTurnDirection().catch((err) => logger.error(err));
