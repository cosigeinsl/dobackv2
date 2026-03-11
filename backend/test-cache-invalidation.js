/**
 * Script para probar la invalidación de cache
 * Ejecutar: cd backend && node test-cache-invalidation.js
 */

const { logger } = require('./scripts/utils/logger');
const axios = require('axios');
async function testCacheInvalidation() {
    try {
        logger.info('🔍 Probando invalidación de cache...');

        const baseUrl = 'http://localhost:9998';
        const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjdhMWEzMWEyLThkMTAtNDQ3MC04ZmQxLTQ5NWU1MGY1MmEzMyIsIm9yZ2FuaXphdGlvbklkIjoiYTVkZmIwYjQtYzYwOC00YTllLWI0N2ItZDU3YTJlNGQ4YzI2Iiwicm9sZSI6IkFETUlOIiwiaWF0IjoxNzMzNDQ0NjM1LCJleHAiOjE3MzM1MzEwMzV9.example';

        const headers = {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
        };

        // Llamada normal (debería usar cache si existe)
        logger.info('1. Llamada normal (posible cache):');
        const response1 = await axios.get(`${baseUrl}/api/telemetry-v2/sessions/daily-summary`, {
            params: {
                from: '2025-12-07',
                to: '2025-12-07',
                vehicleId: '57fb462e-129a-4d4b-b6d2-414deadc5ba6'
            },
            headers
        });
        logger.info(`   Status: ${response1.status}`);
        logger.info(`   Cache-Status: ${response1.headers['x-cache-status'] || 'N/A'}`);
        logger.info(`   Data count: ${response1.data.data?.length || 0}`);

        // Llamada con refresh (debería invalidar cache)
        logger.info('\n2. Llamada con refresh=true:');
        const response2 = await axios.get(`${baseUrl}/api/telemetry-v2/sessions/daily-summary`, {
            params: {
                from: '2025-12-07',
                to: '2025-12-07',
                vehicleId: '57fb462e-129a-4d4b-b6d2-414deadc5ba6',
                refresh: 'true'
            },
            headers
        });
        logger.info(`   Status: ${response2.status}`);
        logger.info(`   Cache-Status: ${response2.headers['x-cache-status'] || 'N/A'}`);
        logger.info(`   Data count: ${response2.data.data?.length || 0}`);

        // Llamada normal nuevamente (debería tener datos frescos en cache)
        logger.info('\n3. Llamada normal después de refresh:');
        const response3 = await axios.get(`${baseUrl}/api/telemetry-v2/sessions/daily-summary`, {
            params: {
                from: '2025-12-07',
                to: '2025-12-07',
                vehicleId: '57fb462e-129a-4d4b-b6d2-414deadc5ba6'
            },
            headers
        });
        logger.info(`   Status: ${response3.status}`);
        logger.info(`   Cache-Status: ${response3.headers['x-cache-status'] || 'N/A'}`);
        logger.info(`   Data count: ${response3.data.data?.length || 0}`);

    } catch (error) {
        logger.error('❌ Error:', error.response?.data || error.message);
    }
}

testCacheInvalidation();