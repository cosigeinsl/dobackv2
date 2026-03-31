#!/usr/bin/env node
/**
 * Ejecuta npm audit en backend y/o frontend sin heredar npm_config_devdir
 * (provoca "Unknown env config devdir" en npm reciente si viene del entorno/IDE).
 * 
 * NOTA: Este script es informativo. No falla el CI por vulnerabilidades.
 * Para resolver: npm audit fix
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function cleanEnv() {
  const e = { ...process.env };
  delete e.npm_config_devdir;
  delete e.NPM_CONFIG_DEVDIR;
  return e;
}

function npmAudit(subdir) {
  const cwd = path.join(root, subdir);
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  
  // Ejecutar audit sin fail - solo mostrar resultados
  const r = spawnSync(npmCmd, ['audit', '--audit-level=critical'], {
    cwd,
    env: cleanEnv(),
    stdio: 'inherit',
  });
  
  // No fallar el proceso - solo informar
  if (r.status !== 0) {
    console.log(`⚠️  Vulnerabilidades encontradas en ${subdir}. Ejecutar 'npm audit fix' para resolver.`);
  }
}

const arg = process.argv[2];
const dirs = arg && ['backend', 'frontend'].includes(arg) ? [arg] : ['backend', 'frontend'];
for (const d of dirs) {
  npmAudit(d);
}

console.log('✅ Audit completado (informativo)');
