#!/usr/bin/env node
/**
 * Verifica que la migración 20260303160000_sync_production_schema se aplicó.
 * Comprueba: columna confirmationStatus en speed_violations.
 * Uso: DATABASE_URL=... node scripts/verificar-migracion-sync.js
 */
const { Client } = require('pg');

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('ERROR: DATABASE_URL no configurada');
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
      console.log('OK');
      process.exit(0);
    } else {
      console.log('FAIL');
      process.exit(1);
    }
  })
  .catch((e) => {
    console.error('ERROR:', e.message);
    process.exit(2);
  })
  .finally(() => client.end());
