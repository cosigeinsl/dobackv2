/**
 * Script temporal para aplicar índices P1 directamente usando Prisma
 * Ejecutar: npx ts-node scripts/apply-indexes-p1.ts
 * 
 * ✅ CORRECCIÓN P1: Añadir índices faltantes para optimizar queries frecuentes
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function applyIndexes() {
    console.log('🚀 Aplicando índices P1...\n');

    const indexes = [
        {
            name: 'Session_organizationId_idx',
            sql: `CREATE INDEX IF NOT EXISTS "Session_organizationId_idx" ON "Session"("organizationId")`
        },
        {
            name: 'Session_organizationId_startTime_idx',
            sql: `CREATE INDEX IF NOT EXISTS "Session_organizationId_startTime_idx" ON "Session"("organizationId", "startTime")`
        },
        {
            name: 'Session_vehicleId_startTime_idx',
            sql: `CREATE INDEX IF NOT EXISTS "Session_vehicleId_startTime_idx" ON "Session"("vehicleId", "startTime")`
        },
        {
            name: 'idx_stability_events_session_timestamp',
            sql: `CREATE INDEX IF NOT EXISTS "idx_stability_events_session_timestamp" ON "stability_events"("session_id", "timestamp")`
        }
    ];

    try {
        for (const index of indexes) {
            console.log(`📝 Creando índice: ${index.name}...`);
            await prisma.$executeRawUnsafe(index.sql);
            console.log(`✅ Índice ${index.name} creado correctamente\n`);
        }

        // Verificar que los índices se crearon
        console.log('🔍 Verificando índices creados...\n');
        const result = await prisma.$queryRawUnsafe(`
            SELECT 
                schemaname,
                tablename,
                indexname
            FROM pg_indexes
            WHERE indexname IN (
                'Session_organizationId_idx',
                'Session_organizationId_startTime_idx',
                'Session_vehicleId_startTime_idx',
                'idx_stability_events_session_timestamp'
            )
            ORDER BY tablename, indexname
        `) as Array<{ schemaname: string; tablename: string; indexname: string }>;

        console.log('✅ Índices verificados:');
        result.forEach(idx => {
            console.log(`   - ${idx.tablename}.${idx.indexname}`);
        });

        console.log('\n✅ Todos los índices P1 aplicados correctamente');
    } catch (error: any) {
        console.error('❌ Error aplicando índices:', error.message);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

applyIndexes()
    .then(() => {
        console.log('\n✅ Script completado exitosamente');
        process.exit(0);
    })
    .catch((error) => {
        console.error('\n❌ Error en el script:', error);
        process.exit(1);
    });

