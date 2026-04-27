const { logger } = require('./scripts/utils/logger');
const axios = require('axios');
async function testSpeedEndpoint() {
  try {
    logger.info('🔍 Testing /api/speed/violations endpoint...');

    // Test the endpoint with the same parameters the frontend is using
    const response = await axios.get('http://localhost:9998/api/speed/violations', {
      params: {
        organizationId: 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26',
        startDate: '2025-12-07',
        endDate: '2025-12-07',
        force: true  // Force refresh to see if it calculates data
      },
      headers: {
        'Authorization': 'Bearer test-token', // This will fail auth but we can see the error
        'Content-Type': 'application/json'
      }
    });

    logger.info('✅ Response received:', response.data);

  } catch (error) {
    logger.info('❌ Error calling endpoint:', error.response?.status, error.response?.data || error.message);

    // Try without auth to see if it's an auth issue
    if (error.response?.status === 401) {
      logger.info('🔐 Auth required, this is expected');
    }
  }
}

testSpeedEndpoint();