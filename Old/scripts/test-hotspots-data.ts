/**
 * Script de prueba para verificar datos de Puntos Negros
 */

import axios from 'axios';

const { logger } = require('./utils/logger');

const BASE_URL = 'http://localhost:9998/api/hotspots';
const ORG_ID = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';

// Token JWT de prueba (obtener del navegador después de login)
const JWT_TOKEN = process.env.JWT_TOKEN || '';

async function testHotspots() {
    logger.info('\n🧪 PRUEBA DE PUNTOS NEGROS\n');
    
    const params = {
        organizationId: ORG_ID,
        startDate: '2025-10-04',  // Fechas con datos reales
        endDate: '2025-12-09',
        minFrequency: 2,
        clusterRadius: 30,
        mode: 'cluster',
        forceRefresh: 'true'
    };

    try {
        // 1. Test critical-points
        logger.info('📍 1. Probando /critical-points...');
        const criticalPoints = await axios.get(`${BASE_URL}/critical-points`, {
            params,
            headers: JWT_TOKEN ? { 'Authorization': `Bearer ${JWT_TOKEN}` } : {}
        });
        
        logger.info('   ✅ Status:', criticalPoints.status);
        logger.info('   📊 Clusters:', criticalPoints.data?.data?.clusters?.length || 0);
        
        if (criticalPoints.data?.data?.clusters?.length > 0) {
            const firstCluster = criticalPoints.data.data.clusters[0];
            logger.info('   🔍 Primer cluster:', {
                id: firstCluster.id,
                lat: firstCluster.lat,
                lng: firstCluster.lng,
                frequency: firstCluster.frequency,
                eventsCount: firstCluster.events?.length || 0
            });
        }

        // 2. Test ranking
        logger.info('\n📊 2. Probando /ranking...');
        const ranking = await axios.get(`${BASE_URL}/ranking`, {
            params: { ...params, limit: 15 },
            headers: JWT_TOKEN ? { 'Authorization': `Bearer ${JWT_TOKEN}` } : {}
        });
        
        logger.info('   ✅ Status:', ranking.status);
        logger.info('   📊 Ranking items:', ranking.data?.data?.ranking?.length || 0);
        
        if (ranking.data?.data?.ranking?.length > 0) {
            const firstRank = ranking.data.data.ranking[0];
            logger.info('   🔍 Primer item:', {
                id: firstRank.id,
                lat: firstRank.lat,
                lng: firstRank.lng,
                frequency: firstRank.frequency,
                severity: firstRank.dominantSeverity,
                eventsCount: firstRank.events?.length || 0
            });
        }

        // 3. Verificar structure
        logger.info('\n🔍 3. Verificando estructura de datos...');
        
        const clusters = criticalPoints.data?.data?.clusters || [];
        const rankingItems = ranking.data?.data?.ranking || [];
        
        logger.info('   📦 Clusters totales:', clusters.length);
        logger.info('   📦 Ranking items totales:', rankingItems.length);
        
        if (clusters.length === 0 && rankingItems.length === 0) {
            logger.info('\n❌ PROBLEMA: No hay datos');
            logger.info('   Posibles causas:');
            logger.info('   1. No hay eventos en stability_events para esas fechas');
            logger.info('   2. No hay eventos con geog poblado');
            logger.info('   3. minFrequency=2 es muy alto');
            logger.info('\n   💡 Ejecuta: npx ts-node scripts/check-events-geog.ts');
        } else {
            logger.info('\n✅ HAY DATOS - El problema puede estar en el frontend');
        }

    } catch (error: any) {
        logger.error('\n❌ ERROR:', error.message);
        if (error.response) {
            logger.error('   Status:', error.response.status);
            logger.error('   Data:', error.response.data);
        }
        if (error.code === 'ECONNREFUSED') {
            logger.error('\n   💡 El backend no está corriendo en puerto 9998');
            logger.error('   Ejecuta: npm run dev (en carpeta backend)');
        }
    }
}

testHotspots().catch(logger.error);
