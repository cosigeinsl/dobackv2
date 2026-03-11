#!/usr/bin/env node
/**
 * 🛡️ GUARDRAILS MAIN SCRIPT
 * 
 * Punto de entrada principal del sistema de guardrails
 */

const { runAllScans } = require('./scanners/scan-all');
const { applyAllFixes } = require('./auto-fix/apply-fixes');
const { logger } = require('../utils/logger');

async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || 'scan';

  logger.info('🛡️  DOBACKSOFT GUARDRAILS SYSTEM\n');
  logger.info('================================================\n');

  switch (command) {
    case 'scan':
      logger.info('📊 Running full scan...\n');
      const { generateSummary } = require('./scanners/scan-all');
      const scanResults = await runAllScans();
      const passed = generateSummary(scanResults);
      const hasCriticalViolations = scanResults.some(
        (r: any) => r.severity === 'critical' && !r.passed
      );
      if (hasCriticalViolations) {
        process.exit(1);
      }
      break;

    case 'fix':
      const dryRun = args.includes('--dry-run');
      logger.info(`🔧 Running auto-fix${dryRun ? ' (dry run)' : ''}...\n`);
      await applyAllFixes(dryRun);
      break;

    case 'scan-and-fix':
      logger.info('🔍 Step 1: Scanning for violations...\n');
      await runAllScans();

      logger.info('\n🔧 Step 2: Applying auto-fixes...\n');
      await applyAllFixes(false);

      logger.info('\n🔍 Step 3: Re-scanning to verify...\n');
      await runAllScans();
      break;

    case 'help':
    default:
      printHelp();
      break;
  }
}

function printHelp() {
  logger.info(`
USAGE:
  npm run guardrails [command] [options]

COMMANDS:
  scan              Run all guardrails scanners (default)
  fix               Apply auto-fixes
  scan-and-fix      Scan → Fix → Re-scan
  help              Show this help

OPTIONS:
  --dry-run         Preview changes without applying (for 'fix' command)

EXAMPLES:
  # Run full scan
  npm run guardrails scan

  # Apply fixes (dry run first to preview)
  npm run guardrails fix --dry-run
  npm run guardrails fix

  # Full cycle: scan, fix, and verify
  npm run guardrails scan-and-fix

INDIVIDUAL SCANNERS:
  npm run guardrails:console-logs
  npm run guardrails:hardcoded-urls
  npm run guardrails:organization-id
  npm run guardrails:component-size

INDIVIDUAL FIXES:
  npm run guardrails:fix-console-logs
  npm run guardrails:fix-hardcoded-urls

For more info, see: scripts/guardrails/README.md
`);
}

if (require.main === module) {
  main().catch((error) => {
    logger.error('\n❌ Fatal error:', error.message);
    process.exit(1);
  });
}

