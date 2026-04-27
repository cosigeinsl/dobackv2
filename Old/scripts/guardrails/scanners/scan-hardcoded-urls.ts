/**
 * 🔍 SCANNER: Hardcoded URLs Detector
 * 
 * Detecta URLs hardcodeadas en lugar de usar config/api.ts
 */

import * as fs from 'fs';
import * as path from 'path';
import { glob } from 'glob';

const { logger } = require('../../utils/logger');

interface Violation {
  file: string;
  line: number;
  url: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
}

async function scanHardcodedUrls(): Promise<Violation[]> {
  const violations: Violation[] = [];
  
  logger.info('🔍 Scanning for hardcoded URLs...\n');
  
  const files = await glob('frontend/src/**/*.{ts,tsx}', {
    ignore: [
      '**/config/api.ts',
      '**/*.test.*',
      '**/setupProxy.js'
    ]
  });
  
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf-8');
    const lines = content.split('\n');
    
    lines.forEach((line, index) => {
      // Detectar URLs hardcodeadas
      const urlPatterns = [
        /['"`](https?:\/\/localhost:\d+[^'"`]*)['"]/g,
        /['"`](https?:\/\/[a-z0-9.-]+:\d+[^'"`]*)['"]/g,
        /['"`](https?:\/\/(?!process\.env)[^'"`]+)['"]/g
      ];
      
      urlPatterns.forEach(pattern => {
        const matches = [...line.matchAll(pattern)];
        
        matches.forEach(match => {
          if (!line.trim().startsWith('//') && 
              !line.includes('// GUARDRAILS:SAFE') &&
              !match[1].includes('example.com') &&
              !match[1].includes('tomtom.com') &&
              !match[1].includes('googleapis.com')) {
            
            violations.push({
              file: path.relative(process.cwd(), file),
              line: index + 1,
              url: match[1],
              severity: 'high'
            });
          }
        });
      });
    });
  }
  
  return violations;
}

async function main() {
  const violations = await scanHardcodedUrls();
  
  if (violations.length === 0) {
    logger.info('✅ No hardcoded URLs found!\n');
    process.exit(0);
  }
  
  logger.info(`❌ Found ${violations.length} hardcoded URLs:\n`);
  
  violations.forEach(v => {
    logger.info(`📄 ${v.file}:${v.line}`);
    logger.info(`   URL: ${v.url}`);
    logger.info();
  });
  
  // Guardar reporte
  const reportPath = path.join(__dirname, '../reports/hardcoded-urls-violations.json');
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify({
    timestamp: new Date().toISOString(),
    totalViolations: violations.length,
    violations
  }, null, 2));
  
  logger.info(`📊 Full report saved to: ${reportPath}`);
  logger.info(`\n💡 Fix: Use API_CONFIG from config/api.ts`);
  logger.info(`   Example: import { API_CONFIG } from '@/config/api';`);
  logger.info(`            const url = \`\${API_CONFIG.BASE_URL}/api/...\`;`);
  
  process.exit(1);
}

if (require.main === module) {
  main().catch((err) => logger.error(err));
}

export { scanHardcodedUrls };

