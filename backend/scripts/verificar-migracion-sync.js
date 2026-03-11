#!/usr/bin/env node
/**
 * Verifica que la migración 20260303160000_sync_production_schema se aplicó.
 * Comprueba: columna confirmationStatus en speed_violations.
 * Uso: DATABASE_URL=... node scripts/verificar-migracion-sync.js
 */
const { Client } = require('pg');

const { logger } = require('./utils/logger');
const url = process.env.DATABASE_URL;
if (!url) {
  logger.error('ERROR: DATABASE_URL no configurada');
  process.exit(2);
}

const client = new Client({ connectionString: url });

client
  .connect()
  .then(() =>
    client.query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='speed_violations' AND column_name='confirmationStatus'"
    )
  )
  .then((r) => {
    if (r.rows.length > 0) {
      logger.info('OK');
      process.exit(0);
    } else {
      logger.info('FAIL');
      process.exit(1);
    }
  })
  .catch((e) => {
    logger.error('ERROR:', e.message);
    process.exit(2);
  })
  .finally(() => client.end());
