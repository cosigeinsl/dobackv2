import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

async function checkFrontalPotential() {
    logger.info('🔍 VERIFICANDO CASOS POTENCIALES DE EVENTOS FRONTALES\n');
    logger.info('='.repeat(60));
    
    // 1. Casos donde SI > SIF (riesgo frontal prioritario)
    const siGreaterThanSif = await prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(*) as count
        FROM "StabilityMeasurement"
        WHERE sif IS NOT NULL 
        AND si IS NOT NULL 
        AND si > sif
        AND si < 0.50;  -- Solo casos con severidad
    `;
    
    // 2. Casos donde SIF < 0.17 (crítico)
    const sifCritical = await prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(*) as count
        FROM "StabilityMeasurement"
        WHERE sif IS NOT NULL 
        AND sif < 0.17
        AND si < 0.50;  -- Solo casos con severidad
    `;
    
    // 3. Total de mediciones con SIF
    const totalWithSif = await prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(*) as count
        FROM "StabilityMeasurement"
        WHERE sif IS NOT NULL;
    `;
    
    // 4. Mediciones con SIF y SI < 0.50 (con severidad)
    const withSifAndSeverity = await prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(*) as count
        FROM "StabilityMeasurement"
        WHERE sif IS NOT NULL 
        AND si < 0.50;
    `;
    
    // 5. Ejemplos de casos potenciales
    const examples = await prisma.$queryRaw<Array<{ 
        id: string; 
        sessionId: string; 
        si: number; 
        sif: number; 
        timestamp: Date;
        ay: number;
        az: number;
    }>>`
        SELECT id, "sessionId", si, sif, timestamp, ay, az
        FROM "StabilityMeasurement"
        WHERE sif IS NOT NULL 
        AND si IS NOT NULL 
        AND ((si > sif) OR (sif < 0.17))
        AND si < 0.50
        ORDER BY timestamp DESC
        LIMIT 10;
    `;
    
    logger.info(`\n📊 ESTADÍSTICAS:`);
    logger.info(`   Total mediciones con SIF: ${Number(totalWithSif[0].count).toLocaleString()}`);
    logger.info(`   Con SIF y severidad (SI < 0.50): ${Number(withSifAndSeverity[0].count).toLocaleString()}`);
    logger.info(`   Casos SI > SIF (riesgo frontal): ${Number(siGreaterThanSif[0].count).toLocaleString()}`);
    logger.info(`   Casos SIF < 0.17 (crítico): ${Number(sifCritical[0].count).toLocaleString()}`);

    if (examples.length > 0) {
        logger.info(`\n📋 EJEMPLOS DE CASOS POTENCIALES (últimos 10):`);
        examples.forEach((e, i) => {
            const tipo = e.si > e.sif ? 'SI > SIF' : (e.sif < 0.17 ? 'SIF < 0.17' : 'Ambos');
            logger.info(`\n   ${i + 1}. ${tipo}`);
            logger.info(`      SI: ${e.si.toFixed(3)}, SIF: ${e.sif.toFixed(3)}`);
            logger.info(`      ay: ${e.ay.toFixed(2)}, az: ${e.az.toFixed(2)}`);
            logger.info(`      Sesión: ${e.sessionId.substring(0, 8)}...`);
            logger.info(`      Timestamp: ${e.timestamp.toISOString()}`);
        });
    } else {
        logger.info(`\n⚠️  No se encontraron casos potenciales con las condiciones actuales.`);
    }
    
    // 6. Verificar si las sesiones procesadas tienen SIF
    const processedSessions = await prisma.$queryRaw<Array<{ 
        sessionId: string; 
        hasSif: boolean;
        eventCount: bigint;
    }>>`
        SELECT 
            s.id as "sessionId",
            COUNT(DISTINCT sm.id) FILTER (WHERE sm.sif IS NOT NULL) > 0 as "hasSif",
            COUNT(se.id) as "eventCount"
        FROM "Session" s
        LEFT JOIN "StabilityMeasurement" sm ON sm."sessionId" = s.id
        LEFT JOIN stability_events se ON se.session_id = s.id
        WHERE s."organizationId" = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26'
        GROUP BY s.id
        HAVING COUNT(se.id) > 0
        LIMIT 5;
    `;
    
    logger.info(`\n🔍 VERIFICACIÓN DE SESIONES PROCESADAS:`);
    processedSessions.forEach((s, i) => {
        logger.info(`   ${i + 1}. Sesión ${s.sessionId.substring(0, 8)}... - Eventos: ${Number(s.eventCount)} - Tiene SIF: ${s.hasSif ? '✅' : '❌'}`);
    });

    logger.info('\n' + '='.repeat(60));

    await prisma.$disconnect();
}

checkFrontalPotential().catch((err) => logger.error(err));
