import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function verificarBasesDatos() {
  try {
    console.log('\n🔍 VERIFICANDO CONEXIÓN Y BASES DE DATOS\n');
    console.log('='.repeat(60));
    
    // 1. Verificar DATABASE_URL desde variables de entorno
    const dbUrl = process.env.DATABASE_URL;
    console.log(`\n📋 DATABASE_URL configurado:`);
    if (dbUrl) {
      // Ocultar contraseña
      const urlOculta = dbUrl.replace(/:([^:@]+)@/, ':****@');
      console.log(`   ${urlOculta}`);
    } else {
      console.log(`   ⚠️  No configurado en variables de entorno`);
    }
    
    // 2. Intentar conectar y listar bases de datos disponibles
    console.log(`\n📊 Verificando conexión a PostgreSQL...`);
    
    try {
      // Consultar información de la base de datos actual
      const dbInfo = await prisma.$queryRaw<Array<{ current_database: string; current_user: string }>>`
        SELECT current_database(), current_user;
      `;
      
      console.log(`\n✅ Conexión exitosa:`);
      console.log(`   Base de datos actual: ${dbInfo[0].current_database}`);
      console.log(`   Usuario: ${dbInfo[0].current_user}`);
      
      // 3. Listar todas las bases de datos disponibles
      const databases = await prisma.$queryRaw<Array<{ datname: string }>>`
        SELECT datname 
        FROM pg_database 
        WHERE datistemplate = false
        ORDER BY datname;
      `;
      
      console.log(`\n📚 Bases de datos disponibles en el servidor:`);
      databases.forEach((db, i) => {
        const isCurrent = db.datname === dbInfo[0].current_database;
        console.log(`   ${i + 1}. ${db.datname}${isCurrent ? ' ← ACTUAL' : ''}`);
      });
      
      // 4. Verificar tablas en la base de datos actual
      const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`
        SELECT tablename 
        FROM pg_tables 
        WHERE schemaname = 'public'
        ORDER BY tablename;
      `;
      
      console.log(`\n📋 Tablas en la base de datos actual (${dbInfo[0].current_database}):`);
      if (tables.length === 0) {
        console.log(`   ⚠️  No hay tablas en el esquema 'public'`);
      } else {
        tables.forEach((t, i) => {
          console.log(`   ${i + 1}. ${t.tablename}`);
        });
      }
      
      // 5. Verificar conteos en tablas clave
      console.log(`\n📊 Conteos en tablas clave:`);
      
      const sessionCount = await prisma.session.count();
      console.log(`   Session: ${sessionCount.toLocaleString()}`);
      
      const eventCount = await prisma.stability_events.count();
      console.log(`   stability_events: ${eventCount.toLocaleString()}`);
      
      const orgCount = await prisma.organization.count();
      console.log(`   Organization: ${orgCount.toLocaleString()}`);
      
      const stabilityCount = await prisma.stabilityMeasurement.count();
      console.log(`   StabilityMeasurement: ${stabilityCount.toLocaleString()}`);
      
      // 6. Verificar si hay datos en otras bases de datos (solo lectura)
      console.log(`\n💡 Si los datos están en otra base de datos, puedes:`);
      console.log(`   1. Cambiar DATABASE_URL en .env`);
      console.log(`   2. O ejecutar: npx prisma db pull`);
      
    } catch (error: any) {
      console.error(`\n❌ Error al conectar:`, error.message);
    }
    
  } catch (error) {
    console.error('❌ Error general:', error);
  } finally {
    await prisma.$disconnect();
  }
}

verificarBasesDatos();
