const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
async function verificarState() {
    try {
        const registros = await prisma.rotativoMeasurement.findMany({
            where: {
                Session: {
                    organizationId: 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26'
                }
            },
            take: 100,
            orderBy: {
                timestamp: 'asc'
            }
        });
        
        logger.info('\n📊 Datos de Rotativo:\n');
        logger.info(`Total registros: ${registros.length}`);
        
        const estadosUnicos = [...new Set(registros.map(r => r.state))];
        logger.info(`\nEstados únicos encontrados: ${estadosUnicos.join(', ')}`);
        
        logger.info('\nPrimeros 20 registros:');
        registros.slice(0, 20).forEach((r, i) => {
            logger.info(`  ${i+1}. State: ${r.state} - ${r.timestamp.toISOString()}`);
        });
        
        // Contar cambios de estado
        let cambios = 0;
        for (let i = 1; i < Math.min(registros.length, 100); i++) {
            if (registros[i].state !== registros[i-1].state) {
                cambios++;
                if (cambios <= 5) {
                    logger.info(`\n  🔄 Cambio #${cambios}: ${registros[i-1].state} → ${registros[i].state} (${registros[i].timestamp.toISOString()})`);
                }
            }
        }
        
        logger.info(`\n  📊 Total cambios en primeros 100: ${cambios}\n`);
        
    } catch (error) {
        logger.error('Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

verificarState().catch((e) => logger.error(e));

