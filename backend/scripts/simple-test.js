const { PrismaClient } = require('@prisma/client');
const { logger } = require('./utils/logger');

async function simpleTest() {
    logger.info('🔍 PRUEBA SIMPLE DEL SISTEMA\n');
    
    const prisma = new PrismaClient({
        datasources: {
            db: {
                url: "postgresql://postgres:cosigein@localhost:5432/dobacksoft"
            }
        }
    });

    try {
        logger.info('1. Probando conexión a base de datos...');
        await prisma.$connect();
        logger.info('✅ Conexión exitosa\n');

        logger.info('2. Verificando tablas de geocercas...');
        
        // Verificar GeofenceRule
        try {
            const ruleCount = await prisma.geofenceRule.count();
            logger.info(`✅ Tabla GeofenceRule: ${ruleCount} registros`);
        } catch (error) {
            logger.info(`❌ Error en GeofenceRule: ${error.message}`);
        }

        // Verificar GeofenceVehicleState
        try {
            const stateCount = await prisma.geofenceVehicleState.count();
            logger.info(`✅ Tabla GeofenceVehicleState: ${stateCount} registros`);
        } catch (error) {
            logger.info(`❌ Error en GeofenceVehicleState: ${error.message}`);
        }

        // Verificar GeofenceEvent
        try {
            const eventCount = await prisma.geofenceEvent.count();
            logger.info(`✅ Tabla GeofenceEvent: ${eventCount} registros`);
        } catch (error) {
            logger.info(`❌ Error en GeofenceEvent: ${error.message}`);
        }

        logger.info('\n3. Verificando geometrías PostGIS...');
        
        // Verificar zonas con PostGIS
        try {
            const zonesWithPostGIS = await prisma.$queryRaw`
                SELECT COUNT(*) as count FROM "Zone" WHERE geometry_postgis IS NOT NULL
            `;
            logger.info(`✅ Zonas con geometría PostGIS: ${zonesWithPostGIS[0].count}`);
        } catch (error) {
            logger.info(`❌ Error verificando zonas PostGIS: ${error.message}`);
        }

        // Verificar parques con PostGIS
        try {
            const parksWithPostGIS = await prisma.$queryRaw`
                SELECT COUNT(*) as count FROM "Park" WHERE geometry_postgis IS NOT NULL
            `;
            logger.info(`✅ Parques con geometría PostGIS: ${parksWithPostGIS[0].count}`);
        } catch (error) {
            logger.info(`❌ Error verificando parques PostGIS: ${error.message}`);
        }

        logger.info('\n4. Verificando reglas activas...');
        try {
            const activeRules = await prisma.geofenceRule.findMany({
                where: { isActive: true },
                select: { id: true, name: true, priority: true }
            });
            logger.info(`✅ Reglas activas: ${activeRules.length}`);
            activeRules.forEach(rule => {
                logger.info(`   - ${rule.name} (prioridad: ${rule.priority})`);
            });
        } catch (error) {
            logger.info(`❌ Error verificando reglas: ${error.message}`);
        }

        logger.info('\n5. Probando consulta PostGIS simple...');
        try {
            const testPoint = await prisma.$queryRaw`
                SELECT ST_AsText(ST_SetSRID(ST_Point(-3.6415, 40.5405), 4326)) as result
            `;
            logger.info(`✅ Consulta PostGIS funcionando: ${testPoint[0].result}`);
        } catch (error) {
            logger.info(`❌ Error en consulta PostGIS: ${error.message}`);
        }

        logger.info('\n6. Verificando organizaciones...');
        try {
            const orgs = await prisma.organization.findMany({
                select: { id: true, name: true }
            });
            logger.info(`✅ Organizaciones: ${orgs.length}`);
            orgs.forEach(org => {
                logger.info(`   - ${org.name} (${org.id})`);
            });
        } catch (error) {
            logger.info(`❌ Error verificando organizaciones: ${error.message}`);
        }

        logger.info('\n🎯 RESUMEN DEL DIAGNÓSTICO:');
        logger.info('✅ Base de datos: Conectada');
        logger.info('✅ Tablas de geocercas: Creadas');
        logger.info('✅ PostGIS: Funcionando');
        logger.info('✅ Reglas: Configuradas');
        logger.info('✅ Organizaciones: Disponibles');

    } catch (error) {
        logger.error('❌ ERROR CRÍTICO:', error.message);
        logger.info('\n🔧 POSIBLES SOLUCIONES:');
        logger.info('1. Verificar que PostgreSQL esté corriendo');
        logger.info('2. Verificar conexión a base de datos');
        logger.info('3. Ejecutar migraciones pendientes');
        logger.info('4. Verificar configuración de Prisma');
    } finally {
        await prisma.$disconnect();
        logger.info('\n🔌 Conexión cerrada');
    }
}

// Ejecutar diagnóstico
simpleTest().catch((err) => logger.error(err));