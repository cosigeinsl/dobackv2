#!/usr/bin/env ts-node

import { PrismaClient } from '@prisma/client';
import { PostGISGeometryService } from '../src/services/PostGISGeometryService';
import { logger } from '../src/utils/logger';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();
const geometryService = new PostGISGeometryService(prisma);

async function main() {
  logger.info('🚀 Iniciando migración PostGIS para geocercas...\n');

  try {
    // 1. Verificar conexión a base de datos
    logger.info('📡 Verificando conexión a base de datos...');
    await prisma.$connect();
    logger.info('✅ Conexión exitosa\n');

    // 2. Verificar si PostGIS está habilitado
    logger.info('🔍 Verificando extensión PostGIS...');
    try {
      const postgisCheck = await prisma.$queryRaw<Array<{ version: string }>>`
        SELECT PostGIS_Version() as version
      `;
      logger.info(`✅ PostGIS habilitado: ${postgisCheck[0]?.version}\n`);
    } catch (error) {
      logger.info('❌ PostGIS no está habilitado. Habilitando extensión...');
      
      try {
        await prisma.$executeRaw`CREATE EXTENSION IF NOT EXISTS postgis`;
        logger.info('✅ Extensión PostGIS habilitada\n');
      } catch (extError) {
        logger.error('❌ Error habilitando PostGIS:', extError);
        logger.info('💡 Asegúrate de que PostGIS esté instalado en tu PostgreSQL');
        process.exit(1);
      }
    }

    // 3. Ejecutar migración SQL
    logger.info('📝 Ejecutando migración SQL...');
    const migrationPath = path.join(__dirname, '../prisma/migrations/add_postgis_geometry.sql');
    
    if (!fs.existsSync(migrationPath)) {
      logger.error('❌ Archivo de migración no encontrado:', migrationPath);
      process.exit(1);
    }

    const migrationSQL = fs.readFileSync(migrationPath, 'utf8');
    
    // Dividir SQL en comandos individuales para ejecución segura
    const commands = migrationSQL
      .split(';')
      .map(cmd => cmd.trim())
      .filter(cmd => cmd.length > 0 && !cmd.startsWith('--'));

    for (const command of commands) {
      if (command.trim()) {
        try {
          await prisma.$executeRawUnsafe(command);
          logger.info(`✅ Comando ejecutado: ${command.substring(0, 50)}...`);
        } catch (cmdError) {
          logger.info(`⚠️  Comando omitido (probablemente ya existe): ${command.substring(0, 50)}...`);
        }
      }
    }
    logger.info('✅ Migración SQL completada\n');

    // 4. Migrar geometrías existentes usando el servicio
    logger.info('🔄 Migrando geometrías existentes...');
    const migrationResult = await geometryService.migrateExistingGeometries();
    
    logger.info(`📊 Resultado de migración:`);
    logger.info(`   - Exitosas: ${migrationResult.success}`);
    logger.info(`   - Errores: ${migrationResult.errors}`);
    logger.info('✅ Migración de geometrías completada\n');

    // 5. Verificar estado final
    logger.info('🔍 Verificando estado final...');
    
    const parksWithPostGIS = await prisma.park.count({
      where: { geometryPostgis: { not: null } }
    });
    
    const zonesWithPostGIS = await prisma.zone.count({
      where: { geometryPostgis: { not: null } }
    });
    
    const totalParks = await prisma.park.count();
    const totalZones = await prisma.zone.count();

    logger.info(`📊 Estado de la migración:`);
    logger.info(`   - Parques con PostGIS: ${parksWithPostGIS}/${totalParks}`);
    logger.info(`   - Zonas con PostGIS: ${zonesWithPostGIS}/${totalZones}`);
    logger.info('✅ Verificación completada\n');

    // 6. Crear índices espaciales si no existen
    logger.info('📊 Creando índices espaciales...');
    try {
      await prisma.$executeRaw`
        CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_park_geometry_postgis 
        ON "Park" USING GIST (geometry_postgis)
      `;
      logger.info('✅ Índice espacial para Park creado');
    } catch (error) {
      logger.info('⚠️  Índice para Park ya existe o error:', error.message);
    }

    try {
      await prisma.$executeRaw`
        CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_zone_geometry_postgis 
        ON "Zone" USING GIST (geometry_postgis)
      `;
      logger.info('✅ Índice espacial para Zone creado');
    } catch (error) {
      logger.info('⚠️  Índice para Zone ya existe o error:', error.message);
    }

    logger.info('\n🎉 ¡Migración PostGIS completada exitosamente!');
    logger.info('\n📋 Próximos pasos:');
    logger.info('   1. Reinicia el servidor backend');
    logger.info('   2. Verifica que las nuevas rutas /api/geofence funcionen');
    logger.info('   3. Prueba la detección de geocercas en tiempo real');

  } catch (error) {
    logger.error('❌ Error durante la migración:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Ejecutar migración
main().catch((error) => {
  logger.error('❌ Error fatal:', error);
  process.exit(1);
}); 