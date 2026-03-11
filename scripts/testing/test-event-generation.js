const { eventDetector } = require('../../backend/src/services/eventDetector');
const { logger } = require('../utils/logger');

async function testEventGeneration() {
  try {
    logger.info('Generating events for session: 14aca91d-8c23-456e-8e39-5c2383fdcf01');

    const result = await eventDetector.detectarYGuardarEventos('14aca91d-8c23-456e-8e39-5c2383fdcf01');
    logger.info('Result:', result);

    process.exit(0);
  } catch (error) {
    logger.error('Error:', error.message);
    process.exit(1);
  }
}

testEventGeneration();
        