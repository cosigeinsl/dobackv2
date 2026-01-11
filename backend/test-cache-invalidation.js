/**
 * Script para probar la invalidación de cache
 * Ejecutar: cd backend && node test-cache-invalidation.js
 */

const axios = require('axios');

async function testCacheInvalidation() {
    try {
        console.log('🔍 Probando invalidación de cache...');

        const baseUrl = 'http://localhost:9998';
        const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjdhMWEzMWEyLThkMTAtNDQ3MC04ZmQxLTQ5NWU1MGY1MmEzMyIsIm9yZ2FuaXphdGlvbklkIjoiYTVkZmIwYjQtYzYwOC00YTllLWI0N2ItZDU3YTJlNGQ4YzI2Iiwicm9sZSI6IkFETUlOIiwiaWF0IjoxNzMzNDQ0NjM1LCJleHAiOjE3MzM1MzEwMzV9.example';

        const headers = {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
        };

        // Llamada normal (debería usar cache si existe)
        console.log('1. Llamada normal (posible cache):');
        const response1 = await axios.get(`${baseUrl}/api/telemetry-v2/sessions/daily-summary`, {
            params: {
                from: '2025-12-07',
                to: '2025-12-07',
                vehicleId: '57fb462e-129a-4d4b-b6d2-414deadc5ba6'
            },
            headers
        });
        console.log(`   Status: ${response1.status}`);
        console.log(`   Cache-Status: ${response1.headers['x-cache-status'] || 'N/A'}`);
        console.log(`   Data count: ${response1.data.data?.length || 0}`);

        // Llamada con refresh (debería invalidar cache)
        console.log('\n2. Llamada con refresh=true:');
        const response2 = await axios.get(`${baseUrl}/api/telemetry-v2/sessions/daily-summary`, {
            params: {
                from: '2025-12-07',
                to: '2025-12-07',
                vehicleId: '57fb462e-129a-4d4b-b6d2-414deadc5ba6',
                refresh: 'true'
            },
            headers
        });
        console.log(`   Status: ${response2.status}`);
        console.log(`   Cache-Status: ${response2.headers['x-cache-status'] || 'N/A'}`);
        console.log(`   Data count: ${response2.data.data?.length || 0}`);

        // Llamada normal nuevamente (debería tener datos frescos en cache)
        console.log('\n3. Llamada normal después de refresh:');
        const response3 = await axios.get(`${baseUrl}/api/telemetry-v2/sessions/daily-summary`, {
            params: {
                from: '2025-12-07',
                to: '2025-12-07',
                vehicleId: '57fb462e-129a-4d4b-b6d2-414deadc5ba6'
            },
            headers
        });
        console.log(`   Status: ${response3.status}`);
        console.log(`   Cache-Status: ${response3.headers['x-cache-status'] || 'N/A'}`);
        console.log(`   Data count: ${response3.data.data?.length || 0}`);

    } catch (error) {
        console.error('❌ Error:', error.response?.data || error.message);
    }
}

testCacheInvalidation();