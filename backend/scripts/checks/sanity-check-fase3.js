/**
 * SANITY CHECK FASE 3
 * Verificar consistencia de eventos detectados
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();

async function sanityCheck() {
    try {
        logger.info('\n🔍 SANITY CHECK FASE 3\n');
        logger.info('='.repeat(80) + '\n');
        
        // 1. Total de eventos
        const total = await prisma.$queryRaw`
            SELECT COUNT(*) AS total 
            FROM stability_events 
            WHERE timestamp >= '2025-10-08'
        `;
        
        logger.info('📊 TOTAL EVENTOS:', total[0].total);
        
        // 2. Desglose por severidad
        const porSeveridad = await prisma.$queryRaw`
            SELECT severity, COUNT(*) AS c
            FROM stability_events
            WHERE timestamp >= '2025-10-08'
            GROUP BY severity
            ORDER BY c DESC
        `;
        
        logger.info('\n📊 DESGLOSE POR SEVERIDAD:');
        porSeveridad.forEach(r => {
            logger.info(`   ${r.severity}: ${r.c}`);
        });
        
        const suma = porSeveridad.reduce((acc, r) => acc + parseInt(r.c), 0);
        logger.info('   ───────────────');
        logger.info(`   SUMA: ${suma}`);
        
        logger.info(`\n✅ Total coincide: ${total[0].total == suma ? 'SÍ ✅' : 'NO ❌'}`);
        
        // 3. Validación SI < 0.50
        const validacionSI = await prisma.$queryRaw`
            SELECT 
                COUNT(*) FILTER (WHERE (details->>'si')::float < 0.50) AS eventos_si_menor_050,
                COUNT(*) AS total
            FROM stability_events
            WHERE timestamp >= '2025-10-08'
        `;
        
        logger.info('\n📊 VALIDACIÓN SI < 0.50:');
        logger.info(`   Eventos con SI < 0.50: ${validacionSI[0].eventos_si_menor_050}`);
        logger.info(`   Total eventos: ${validacionSI[0].total}`);
        
        logger.info(`\n✅ Todos tienen SI < 0.50: ${validacionSI[0].eventos_si_menor_050 == validacionSI[0].total ? 'SÍ ✅' : 'NO ❌'}`);
        
        // 4. Distribución de SI
        logger.info('\n📊 DISTRIBUCIÓN SI:');
        
        const distribucionSI = await prisma.$queryRaw`
            SELECT 
                COUNT(*) FILTER (WHERE (details->>'si')::float < 0.20) AS graves,
                COUNT(*) FILTER (WHERE (details->>'si')::float >= 0.20 AND (details->>'si')::float < 0.35) AS moderados,
                COUNT(*) FILTER (WHERE (details->>'si')::float >= 0.35 AND (details->>'si')::float < 0.50) AS leves,
                COUNT(*) FILTER (WHERE (details->>'si')::float >= 0.50) AS incorrectos
            FROM stability_events
            WHERE timestamp >= '2025-10-08'
        `;
        
        logger.info(`   SI < 0.20 (GRAVE): ${distribucionSI[0].graves}`);
        logger.info(`   0.20 ≤ SI < 0.35 (MODERADA): ${distribucionSI[0].moderados}`);
        logger.info(`   0.35 ≤ SI < 0.50 (LEVE): ${distribucionSI[0].leves}`);
        logger.info(`   SI ≥ 0.50 (INCORRECTOS): ${distribucionSI[0].incorrectos}`);
        
        logger.info(`\n✅ Sin eventos incorrectos: ${distribucionSI[0].incorrectos == 0 ? 'SÍ ✅' : 'NO ❌'}`);
        
        // 5. Eventos con GPS
        const conGPS = await prisma.stabilityEvent.count({
            where: {
                timestamp: { gte: new Date('2025-10-08') },
                lat: { not: 0 },
                lon: { not: 0 }
            }
        });
        
        const totalEventos = parseInt(total[0].total);
        const porcentajeGPS = (conGPS / totalEventos * 100).toFixed(1);
        
        logger.info('\n📍 EVENTOS CON GPS:');
        logger.info(`   Con coordenadas: ${conGPS} de ${totalEventos} (${porcentajeGPS}%)`);
        logger.info(`   Sin coordenadas: ${totalEventos - conGPS}`);
        
        // RESUMEN FINAL
        logger.info('\n' + '='.repeat(80));
        logger.info('✅ RESUMEN SANITY CHECK\n');
        
        const todoBien = 
            total[0].total == suma &&
            validacionSI[0].eventos_si_menor_050 == validacionSI[0].total &&
            distribucionSI[0].incorrectos == 0;
        
        if (todoBien) {
            logger.info('✅ TODOS LOS CHECKS PASARON');
            logger.info('✅ FASE 3 CERRADA OFICIALMENTE\n');
        } else {
            logger.info('❌ HAY INCONSISTENCIAS - REVISAR\n');
        }
        
        logger.info('='.repeat(80) + '\n');
        
    } catch (error) {
        logger.error('\n❌ ERROR:', error.message);
        logger.error(error.stack);
    } finally {
        await prisma.$disconnect();
    }
}

sanityCheck();

