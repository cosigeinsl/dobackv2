#!/usr/bin/env node
/**
 * Ejecuta npm audit en backend y/o frontend sin heredar npm_config_devdir
 * (provoca "Unknown env config devdir" en npm reciente si viene del entorno/IDE).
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
  const r = spawnSync(npmCmd, ['audit', '--audit-level=critical'], {
    cwd,
    env: cleanEnv(),
    stdio: 'inherit',
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const arg = process.argv[2];
const dirs = arg && ['backend', 'frontend'].includes(arg) ? [arg] : ['backend', 'frontend'];
for (const d of dirs) {
  npmAudit(d);
}
