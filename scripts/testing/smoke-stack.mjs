#!/usr/bin/env node
/**
 * Primer smoke test del stack local (DoD: health 200).
 * Requiere backend en 9998 y, si SMOKE_FRONTEND=1, frontend en 5174.
 *
 * Uso (tras ./iniciar.sh o iniciar.ps1):
 *   npm run test:smoke
 *   BACKEND_URL=http://127.0.0.1:9998 node scripts/testing/smoke-stack.mjs
 *   npm run test:smoke:full
 */

const BACKEND = process.env.BACKEND_URL || 'http://localhost:9998';
const FRONTEND = process.env.FRONTEND_URL || 'http://localhost:5174';
const CHECK_FRONTEND =
  process.env.SMOKE_FRONTEND === '1' || process.argv.includes('--frontend');

async function main() {
  const healthUrl = `${BACKEND.replace(/\/$/, '')}/health`;
  let res;
  try {
    res = await fetch(healthUrl, { signal: AbortSignal.timeout(10000) });
  } catch (e) {
    process.stderr.write(
      `[smoke] FAIL: no se pudo conectar a ${healthUrl}\n` +
        `  ¿Stack levantado? (./iniciar.sh o .\\iniciar.ps1)\n` +
        `  ${e.message}\n`
    );
    process.exit(1);
  }

  let body;
  try {
    body = await res.json();
  } catch {
    process.stderr.write('[smoke] FAIL /health no devolvió JSON\n');
    process.exit(1);
  }

  // Contrato M3-2: 200 + healthy|degraded; 503 = unhealthy (p. ej. sin PostgreSQL)
  if (res.status === 503) {
    process.stderr.write(
      `[smoke] FAIL GET /health -> 503 (BBDD u otro check crítico). Levantá PostgreSQL:\n` +
        `  npm run dev:db && npm run dev:migrate\n`
    );
    process.exit(1);
  }
  if (res.status !== 200) {
    process.stderr.write(`[smoke] FAIL GET /health status=${res.status}\n`);
    process.exit(1);
  }

  const apiStatus = body.status;
  if (apiStatus === 'healthy' || apiStatus === 'degraded') {
    process.stdout.write(`[smoke] OK GET /health -> 200 (${apiStatus})\n`);
  } else if (apiStatus === 'OK') {
    process.stdout.write(`[smoke] OK GET /health -> 200 (legacy OK)\n`);
  } else {
    process.stderr.write(
      `[smoke] FAIL /health status inesperado: ${JSON.stringify(apiStatus)}\n`
    );
    process.exit(1);
  }

  if (CHECK_FRONTEND) {
    try {
      const fr = await fetch(FRONTEND.replace(/\/$/, ''), {
        signal: AbortSignal.timeout(10000),
      });
      if (fr.status !== 200) {
        process.stderr.write(`[smoke] FAIL frontend status=${fr.status}\n`);
        process.exit(1);
      }
      process.stdout.write(`[smoke] OK GET frontend -> 200\n`);
    } catch (e) {
      process.stderr.write(`[smoke] FAIL frontend ${FRONTEND}: ${e.message}\n`);
      process.exit(1);
    }
  }
}

main();
