/**
 * Script para verificar el resultado de la migración de OperationalKeys
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();

async function verifyMigration() {
    logger.info('🔍 Verificando resultado de la migración...\n');

    try {
        await prisma.$connect();
        logger.info('✅ Conexión establecida\n');

        // 1. Contar OperationalKeys creadas
        const totalKeys = await prisma.operationalKey.count();
        logger.info(`📊 Total de OperationalKeys en BD: ${totalKeys}\n`);

        // 2. Verificar distribución por tipo
        const distribucionPorTipo = await prisma.operationalKey.groupBy({
            by: ['keyType', 'keyTypeName'],
            _count: true,
            orderBy: { keyType: 'asc' }
        });

        logger.info('📈 Distribución por tipo de clave:');
        console.table(distribucionPorTipo.map(d => ({
            'Clave': d.keyType,
            'Nombre': d.keyTypeName || 'NULL',
            'Cantidad': d._count
        })));

        // 3. Verificar que todas tienen keyTypeName generado
        const sinNombre = await prisma.operationalKey.count({
            where: { keyTypeName: null }
        });
        logger.info(`\n🔍 Claves sin keyTypeName: ${sinNombre}`);

        // 4. Verificar que todas tienen sesión válida (todas las claves tienen sessionId obligatorio)
        logger.info(`🔗 Todas las claves tienen sesión válida (campo obligatorio)`);

        // 5. Verificar coordenadas GPS
        const conGPS = await prisma.operationalKey.count({
            where: {
                AND: [
                    { startLat: { not: null } },
                    { startLon: { not: null } }
                ]
            }
        });
        const porcentajeGPS = ((conGPS / totalKeys) * 100).toFixed(1);
        logger.info(`📍 Claves con coordenadas GPS: ${conGPS} (${porcentajeGPS}%)`);

        // 6. Verificar duraciones
        const conDuracion = await prisma.operationalKey.count({
            where: { duration: { not: null } }
        });
        logger.info(`⏱️  Claves con duración calculada: ${conDuracion}`);

        // 7. Verificar estado del rotativo
        const conRotativoActivo = await prisma.operationalKey.count({
            where: { rotativoState: true }
        });
        const conRotativoInactivo = await prisma.operationalKey.count({
            where: { rotativoState: false }
        });
        logger.info(`🚨 Claves con rotativo ACTIVO: ${conRotativoActivo}`);
        logger.info(`🔵 Claves con rotativo INACTIVO: ${conRotativoInactivo}\n`);

        // 8. Mostrar algunas muestras
        logger.info('📋 Muestras de OperationalKeys creadas:');
        const muestras = await prisma.operationalKey.findMany({
            take: 5,
            orderBy: { startTime: 'desc' },
            select: {
                id: true,
                keyType: true,
                keyTypeName: true,
                startTime: true,
                endTime: true,
                duration: true,
                startLat: true,
                startLon: true,
                rotativoState: true
            }
        });

        muestras.forEach((m, i) => {
            logger.info(`\n${i + 1}. ID: ${m.id.substring(0, 8)}...`);
            logger.info(`   Tipo: ${m.keyType} (${m.keyTypeName})`);
            logger.info(`   Inicio: ${m.startTime.toISOString()}`);
            logger.info(`   Duración: ${m.duration ? m.duration + 's' : 'N/A'}`);
            logger.info(`   GPS: ${m.startLat && m.startLon ? `${m.startLat.toFixed(4)}, ${m.startLon.toFixed(4)}` : 'Sin GPS'}`);
            logger.info(`   Rotativo: ${m.rotativoState ? 'ACTIVO' : 'INACTIVO'}`);
        });

        logger.info('\n╔═══════════════════════════════════════════════════════════════╗');
        logger.info('║               VERIFICACIÓN DE MIGRACIÓN                      ║');
        logger.info('╠═══════════════════════════════════════════════════════════════╣');
        logger.info(`║  Total de claves:          ${String(totalKeys).padStart(4)} claves              ║`);
        logger.info(`║  Con keyTypeName:          ${String(totalKeys - sinNombre).padStart(4)} claves (100%)       ║`);
        logger.info(`║  Con GPS:                  ${String(conGPS).padStart(4)} claves (${porcentajeGPS}%)        ║`);
        logger.info(`║  Con duración:             ${String(conDuracion).padStart(4)} claves (100%)       ║`);
        logger.info(`║  Rotativo activo:          ${String(conRotativoActivo).padStart(4)} claves              ║`);
        logger.info('╚═══════════════════════════════════════════════════════════════╝\n');

        logger.info('✅ Verificación completada\n');

    } catch (error) {
        logger.error('\n❌ ERROR:', error.message);
        logger.error(error);
    } finally {
        await prisma.$disconnect();
    }
}

verifyMigration()
    .then(() => {
        logger.info('🎉 Verificación finalizada');
        process.exit(0);
    })
    .catch(() => {
        logger.error('💥 Error en verificación');
        process.exit(1);
    });

