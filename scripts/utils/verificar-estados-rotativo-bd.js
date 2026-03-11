/**
 * Verificar qué estados hay en la tabla RotativoMeasurement de la BD
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('./logger');
const prisma = new PrismaClient();

async function verificarEstados() {
    logger.info('\n═══════════════════════════════════════════════════════════');
    logger.info('VERIFICACIÓN DE ESTADOS EN ROTATIVOMEASUREMENT');
    logger.info('═══════════════════════════════════════════════════════════\n');

    try {
        // Contar total de mediciones
        const total = await prisma.rotativoMeasurement.count();
        logger.info(`📊 Total mediciones en BD: ${total}\n`);

        // Contar por estado
        const estados = await prisma.$queryRaw`
            SELECT 
                state,
                COUNT(*) as count
            FROM "RotativoMeasurement"
            GROUP BY state
            ORDER BY state::int
        `;

        logger.info('📋 Distribución por estado:\n');
        
        const nombres = {
            '0': 'Taller / Fuera de servicio',
            '1': 'Operativo en Parque',
            '2': 'Emergencia con rotativo',
            '3': 'En Siniestro',
            '4': 'Fin de Actuación',
            '5': 'Regreso al Parque'
        };

        let total1 = 0;
        estados.forEach(e => {
            const count = parseInt(e.count);
            const percentage = ((count / total) * 100).toFixed(2);
            const nombre = nombres[e.state] || 'Desconocido';
            logger.info(`   Estado ${e.state} (${nombre}): ${count} (${percentage}%)`);
        });

        logger.info('\n📊 ANÁLISIS:\n');

        const estados2a5 = estados.filter(e => ['2', '3', '4', '5'].includes(e.state));
        if (estados2a5.length === 0) {
            logger.info('   ⚠️  NO HAY ESTADOS 2-5 en la base de datos');
            logger.info('   → Los vehículos nunca salieron en emergencias');
            logger.info('   → O los archivos ROTATIVO no contienen esos datos\n');
        } else {
            const totalOperaciones = estados2a5.reduce((sum, e) => sum + parseInt(e.count), 0);
            const pctOperaciones = ((totalOperaciones / total) * 100).toFixed(2);
            logger.info(`   ✅ HAY ${totalOperaciones} mediciones en operaciones (${pctOperaciones}%)\n`);
        }

        // Mostrar sesiones con más estados 2-5
        logger.info('🔍 Sesiones con más tiempo en operaciones (Estados 2-5):\n');
        
        const sessionesOperaciones = await prisma.$queryRaw`
            SELECT 
                s.id,
                s."vehicleId",
                s."startTime",
                COUNT(CASE WHEN rm.state IN ('2', '3', '4', '5') THEN 1 END) as operacion_count,
                COUNT(*) as total_count
            FROM "Session" s
            LEFT JOIN "RotativoMeasurement" rm ON s.id = rm."sessionId"
            WHERE rm.id IS NOT NULL
            GROUP BY s.id, s."vehicleId", s."startTime"
            HAVING COUNT(CASE WHEN rm.state IN ('2', '3', '4', '5') THEN 1 END) > 0
            ORDER BY operacion_count DESC
            LIMIT 10
        `;

        if (sessionesOperaciones.length === 0) {
            logger.info('   ❌ NO hay ninguna sesión con estados 2-5\n');
        } else {
            sessionesOperaciones.forEach((s, idx) => {
                const pct = ((parseInt(s.operacion_count) / parseInt(s.total_count)) * 100).toFixed(1);
                logger.info(`   ${idx + 1}. Sesión ${s.id.substring(0, 8)}...`);
                logger.info(`      Operaciones: ${s.operacion_count}/${s.total_count} (${pct}%)`);
                logger.info(`      Inicio: ${new Date(s.startTime).toLocaleString()}\n`);
            });
        }

        logger.info('═══════════════════════════════════════════════════════════');
        logger.info('VERIFICACIÓN COMPLETADA');
        logger.info('═══════════════════════════════════════════════════════════\n');

    } catch (error) {
        logger.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

verificarEstados();

