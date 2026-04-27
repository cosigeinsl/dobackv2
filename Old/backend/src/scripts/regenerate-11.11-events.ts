#!/usr/bin/env ts-node

import { execSync } from 'child_process';
import { logger } from '../utils/logger';

async function main() {
  logger.info('🚀 Starting regeneration of stability events for vehicle 11.11 (DOBACK024) with --force flag');
  
  try {
    // Run the regeneration script with --force flag to delete and recreate events
    // Using the specific session ID for DOBACK024 from previous investigation
    const command = 'npx ts-node src/scripts/regenerar-datos-sesiones.ts --sessionId 11 --force';
    
    logger.info(`Executing: ${command}`);
    const output = execSync(command, { stdio: 'pipe', encoding: 'utf8' });
    
    logger.info('✅ Regeneration completed successfully');
    logger.info(`Output: ${output}`);
    
  } catch (error: any) {
    logger.error('❌ Error during regeneration:', error.message);
    if (error.stdout) logger.error('STDOUT:', error.stdout.toString());
    if (error.stderr) logger.error('STDERR:', error.stderr.toString());
    process.exit(1);
  }
}

main().catch(error => {
  logger.error('💥 Unhandled error in regeneration script:', error);
  process.exit(1);
});