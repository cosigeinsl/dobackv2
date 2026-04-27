import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

async function verificarBasesDatos() {
  try {
    logger.info('\n🔍 VERIFICANDO CONEXIÓN Y BASES DE DATOS\n');
    logger.info('='.repeat(60));
    
    // 1. Verificar DATABASE_URL desde variables de entorno
    const dbUrl = process.env.DATABASE_URL;
    logger.info(`\n📋 DATABASE_URL configurado:`);
    if (dbUrl) {
      // Ocultar contraseña
      const urlOculta = dbUrl.replace(/:([^:@]+)@/, ':****@');
      logger.info(`   ${urlOculta}`);
    } else {
      logger.info(`   ⚠️  No configurado en variables de entorno`);
    }
    
    // 2. Intentar conectar y listar bases de datos disponibles
    logger.info(`\n📊 Verificando conexión a PostgreSQL...`);
    
    try {
      // Consultar información de la base de datos actual
      const dbInfo = await prisma.$queryRaw<Array<{ current_database: string; current_user: string }>>`
        SELECT current_database(), current_user;
      `;
      
      logger.info(`\n✅ Conexión exitosa:`);
      logger.info(`   Base de datos actual: ${dbInfo[0].current_database}`);
      logger.info(`   Usuario: ${dbInfo[0].current_user}`);
      
      // 3. Listar todas las bases de datos disponibles
      const databases = await prisma.$queryRaw<Array<{ datname: string }>>`
        SELECT datname 
        FROM pg_database 
        WHERE datistemplate = false
        ORDER BY datname;
      `;
      
      logger.info(`\n📚 Bases de datos disponibles en el servidor:`);
      databases.forEach((db, i) => {
        const isCurrent = db.datname === dbInfo[0].current_database;
        logger.info(`   ${i + 1}. ${db.datname}${isCurrent ? ' ← ACTUAL' : ''}`);
      });
      
      // 4. Verificar tablas en la base de datos actual
      const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`
        SELECT tablename 
        FROM pg_tables 
        WHERE schemaname = 'public'
        ORDER BY tablename;
      `;
      
      logger.info(`\n📋 Tablas en la base de datos actual (${dbInfo[0].current_database}):`);
      if (tables.length === 0) {
        logger.info(`   ⚠️  No hay tablas en el esquema 'public'`);
      } else {
        tables.forEach((t, i) => {
          logger.info(`   ${i + 1}. ${t.tablename}`);
        });
      }
      
      // 5. Verificar conteos en tablas clave
      logger.info(`\n📊 Conteos en tablas clave:`);
      
      const sessionCount = await prisma.session.count();
      logger.info(`   Session: ${sessionCount.toLocaleString()}`);
      
      const eventCount = await prisma.stability_events.count();
      logger.info(`   stability_events: ${eventCount.toLocaleString()}`);
      
      const orgCount = await prisma.organization.count();
      logger.info(`   Organization: ${orgCount.toLocaleString()}`);
      
      const stabilityCount = await prisma.stabilityMeasurement.count();
      logger.info(`   StabilityMeasurement: ${stabilityCount.toLocaleString()}`);
      
      // 6. Verificar si hay datos en otras bases de datos (solo lectura)
      logger.info(`\n💡 Si los datos están en otra base de datos, puedes:`);
      logger.info(`   1. Cambiar DATABASE_URL en .env`);
      logger.info(`   2. O ejecutar: npx prisma db pull`);
      
    } catch (error: any) {
      logger.error(`\n❌ Error al conectar:`, error.message);
    }
    
  } catch (error) {
    logger.error('❌ Error general:', error);
  } finally {
    await prisma.$disconnect();
  }
}

verificarBasesDatos();
