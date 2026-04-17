#!/usr/bin/env node
/**
 * 🛡️ GUARDRAILS MAIN SCRIPT
 * 
 * Punto de entrada principal del sistema de guardrails
 */

const { runAllScans } = require('./scanners/scan-all');
const { applyAllFixes } = require('./auto-fix/apply-fixes');
const { logger } = require('../utils/logger');
const fs = require('fs');
const path = require('path');

type ScanResult = { scanner: string; violations: number; severity: string; passed: boolean };

/**
 * T5-04 ratchet: compare critical scanners against a frozen baseline.
 * - violations > baseline → FAIL (a PR introduced new violations).
 * - violations == baseline → PASS (deuda pre-existente, tolerada).
 * - violations < baseline → PASS + nudge to lower the baseline in a follow-up PR.
 */
function enforceRatchet(results: ScanResult[]): boolean {
  const baselinePath = path.join(__dirname, 'baseline.json');
  if (!fs.existsSync(baselinePath)) {
    logger.warn('⚠️  No baseline.json found — skipping ratchet (CI will rely on scanner `passed` flag only).');
    return !results.some((r) => r.severity === 'critical' && !r.passed);
  }

  const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
  const thresholds: Record<string, number> = baseline.thresholds || {};

  let ratchetOk = true;
  logger.info('\n🔒 Ratchet check (critical scanners vs baseline):');

  for (const r of results) {
    if (r.severity !== 'critical') continue;
    const limit = thresholds[r.scanner];
    if (limit === undefined) {
      logger.warn(`   ⚠️  ${r.scanner}: no baseline entry — treating any violation as failure.`);
      if (r.violations > 0) ratchetOk = false;
      continue;
    }
    if (r.violations > limit) {
      logger.error(`   ❌ ${r.scanner}: ${r.violations} violations (baseline allows ${limit}). A commit introduced ${r.violations - limit} new violation(s).`);
      ratchetOk = false;
    } else if (r.violations < limit) {
      logger.info(`   ✅ ${r.scanner}: ${r.violations} violations (baseline ${limit}). Consider lowering the baseline to ${r.violations} in a follow-up PR.`);
    } else {
      logger.info(`   ✅ ${r.scanner}: ${r.violations} violations (at baseline).`);
    }
  }

  return ratchetOk;
}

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
      generateSummary(scanResults);
      const ratchetOk = enforceRatchet(scanResults as ScanResult[]);
      if (!ratchetOk) {
        logger.error('\n❌ Guardrails ratchet failed — new critical violations introduced.');
        process.exit(1);
      }
      logger.info('\n✅ Guardrails ratchet passed.');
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

