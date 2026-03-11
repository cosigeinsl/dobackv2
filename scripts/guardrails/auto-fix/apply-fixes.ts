/**
 * 🔧 AUTO-FIX ORCHESTRATOR
 * 
 * Ejecuta todos los auto-fixes en orden seguro
 */

import { fixConsoleLogs } from './fix-console-logs';
import { fixHardcodedUrls } from './fix-hardcoded-urls';

const { logger } = require('../../utils/logger');

interface FixResult {
  name: string;
  filesModified: number;
  changesApplied: number;
  success: boolean;
}

async function applyAllFixes(dryRun: boolean = false): Promise<FixResult[]> {
  const results: FixResult[] = [];
  
  logger.info('🛡️  DOBACKSOFT AUTO-FIX ENGINE\n');
  logger.info(dryRun ? '⚠️  DRY RUN MODE - No changes will be applied\n' : '');
  logger.info('================================================\n');
  
  // 1. Fix logger.infos
  logger.info('1️⃣  Fixing console.* calls...\n');
  try {
    const consoleFixes = await fixConsoleLogs(dryRun);
    const totalChanges = consoleFixes.reduce((sum, f) => sum + f.changes, 0);
    
    results.push({
      name: 'Console Logs',
      filesModified: consoleFixes.length,
      changesApplied: totalChanges,
      success: true
    });
    
    logger.info(`   ✅ ${consoleFixes.length} files, ${totalChanges} changes\n`);
  } catch (error: any) {
    logger.error(`   ❌ Error: ${error.message}\n`);
    results.push({
      name: 'Console Logs',
      filesModified: 0,
      changesApplied: 0,
      success: false
    });
  }
  
  // 2. Fix hardcoded URLs
  logger.info('2️⃣  Fixing hardcoded URLs...\n');
  try {
    const urlFixes = await fixHardcodedUrls(dryRun);
    const totalChanges = urlFixes.reduce((sum, f) => sum + f.changes, 0);
    
    results.push({
      name: 'Hardcoded URLs',
      filesModified: urlFixes.length,
      changesApplied: totalChanges,
      success: true
    });
    
    logger.info(`   ✅ ${urlFixes.length} files, ${totalChanges} changes\n`);
  } catch (error: any) {
    logger.error(`   ❌ Error: ${error.message}\n`);
    results.push({
      name: 'Hardcoded URLs',
      filesModified: 0,
      changesApplied: 0,
      success: false
    });
  }
  
  return results;
}

function printSummary(results: FixResult[], dryRun: boolean) {
  logger.info('\n================================================');
  logger.info('📊 SUMMARY\n');
  
  const totalFiles = results.reduce((sum, r) => sum + r.filesModified, 0);
  const totalChanges = results.reduce((sum, r) => sum + r.changesApplied, 0);
  const successful = results.filter(r => r.success).length;
  
  results.forEach(r => {
    const status = r.success ? '✅' : '❌';
    logger.info(`${status} ${r.name}: ${r.filesModified} files, ${r.changesApplied} changes`);
  });
  
  logger.info(`\nTotal: ${totalFiles} files modified, ${totalChanges} changes applied`);
  logger.info(`Success: ${successful}/${results.length} fixers\n`);
  
  if (dryRun) {
    logger.info('⚠️  This was a DRY RUN - no changes were applied');
    logger.info('💡 Run without --dry-run to apply fixes\n');
  } else {
    logger.info('✅ All fixes applied successfully!\n');
    logger.info('💡 Next steps:');
    logger.info('   1. Review changes with git diff');
    logger.info('   2. Run tests to verify');
    logger.info('   3. Commit changes\n');
  }
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  
  const startTime = Date.now();
  const results = await applyAllFixes(dryRun);
  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  
  printSummary(results, dryRun);
  
  logger.info(`⏱️  Completed in ${duration}s\n`);
  
  const allSuccess = results.every(r => r.success);
  process.exit(allSuccess ? 0 : 1);
}

if (require.main === module) {
  main().catch(logger.error);
}

export { applyAllFixes };

