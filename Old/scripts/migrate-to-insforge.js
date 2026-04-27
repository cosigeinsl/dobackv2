#!/usr/bin/env node
/**
 * Script para migrar schema de Prisma a InsForge de forma incremental
 * Ejecuta: node scripts/migrate-to-insforge.js
 */

const fs = require('fs');
const { execSync } = require('child_process');
const path = require('path');

// Tablas principales a migrar (en orden de dependencia)
const TABLES_PRIORITY = [
  // Core - sin dependencias
  'Organization',
  'User', 
  'Vehicle',
  'Park',
  'Zone',
  'Geofence',
  
  // Con dependencias
  'Session',
  'VehicleConfiguration',
  'OrganizationConfig',
  'UserConfig',
  
  // Datos de telemetría
  'GpsMeasurement',
  'StabilityMeasurement',
  'CanMeasurement',
  'RotativoMeasurement',
  
  // Eventos y alertas
  'Event',
  'GestorDeEvento',
  'Alert',
  'AlertRule',
  
  // Reportes y métricas
  'AdvancedVehicleKPI',
  'VehicleKPI',
  'DailyKPI',
  'Report',
  
  // Archivos y jobs
  'IngestionJob',
  'ArchivoSubido',
  'ProcessingEvent',
  
  // Mantenimiento
  'MaintenanceRecord',
  'MaintenanceSchedule',
  
  // IA y sugerencias
  'SugerenciaIA',
  'Lens',
  
  // Training
  'TrainingUser',
  'TrainingRoute',
  'TrainingSession',
  'Evaluation',
  
  // Logs y auditoría
  'AuditLog',
  'TrainingAuditLog',
  'ProcessingLog',
];

async function getPrismaSQL() {
  console.log('Generando SQL desde Prisma schema...');
  try {
    const output = execSync(
      'cd /Users/antoniohermoso/repos/dobackv2/backend && npx prisma migrate diff --from-empty --to-schema-datamodel ../prisma/schema.prisma --script 2>/dev/null',
      { encoding: 'utf-8', maxBuffer: 10 * 1024 * 1024 }
    );
    return output;
  } catch (e) {
    console.error('Error generando SQL:', e.message);
    return null;
  }
}

function extractTableSQL(fullSQL, tableName) {
  // Extraer CREATE TABLE para una tabla específica
  const tableRegex = new RegExp(
    `-- CreateTable\s+CREATE TABLE "${tableName}" \((.|[\r\n])*?\);`,
    'gi'
  );
  const match = fullSQL.match(tableRegex);
  return match ? match[0] : null;
}

function extractEnumSQL(fullSQL) {
  // Extraer todos los CREATE TYPE (enums)
  const enumRegex = /CREATE TYPE "[^"]+" AS ENUM \([^)]+\);/g;
  return fullSQL.match(enumRegex) || [];
}

async function executeSQL(sql) {
  const tempFile = path.join('/tmp', `insforge-migration-${Date.now()}.sql`);
  fs.writeFileSync(tempFile, sql);
  
  try {
    const result = execSync(
      `npx @insforge/cli db query "${sql.replace(/"/g, '\\"')}"`,
      { encoding: 'utf-8', timeout: 60000 }
    );
    console.log('✓ Ejecutado correctamente');
    return true;
  } catch (e) {
    console.error('✗ Error:', e.message);
    return false;
  } finally {
    if (fs.existsSync(tempFile)) {
      fs.unlinkSync(tempFile);
    }
  }
}

async function migrateTable(tableName, fullSQL) {
  console.log(`\nMigrando tabla: ${tableName}`);
  const tableSQL = extractTableSQL(fullSQL, tableName);
  
  if (!tableSQL) {
    console.log(`  ⚠ No se encontró SQL para ${tableName}`);
    return false;
  }
  
  // Simplificar SQL para InsForge (quitar algunos constraints complejos)
  const simplifiedSQL = tableSQL
    .replace(/geometry/g, 'JSONB')  // PostGIS no disponible
    .replace(/geography/g, 'JSONB')
    .replace(/@@[^,]+/g, '') // Remover algunos decorators
    .replace(/\n/g, ' ')
    .replace(/\s+/g, ' ');
  
  return await executeSQL(simplifiedSQL);
}

async function main() {
  console.log('=== Migración DobackSoft → InsForge ===\n');
  
  // 1. Obtener SQL completo
  const fullSQL = await getPrismaSQL();
  if (!fullSQL) {
    console.error('No se pudo generar el SQL');
    process.exit(1);
  }
  
  console.log(`SQL generado: ${fullSQL.length} caracteres`);
  
  // 2. Crear enums primero
  console.log('\n--- Creando ENUMs ---');
  const enums = extractEnumSQL(fullSQL);
  for (const enumSQL of enums) {
    const enumName = enumSQL.match(/TYPE "([^"]+)"/)[1];
    console.log(`Creando enum: ${enumName}`);
    await executeSQL(enumSQL);
  }
  
  // 3. Crear tablas en orden
  console.log('\n--- Creando tablas ---');
  const results = [];
  
  for (const table of TABLES_PRIORITY) {
    const success = await migrateTable(table, fullSQL);
    results.push({ table, success });
  }
  
  // 4. Resumen
  console.log('\n=== Resumen de migración ===');
  const successful = results.filter(r => r.success);
  const failed = results.filter(r => !r.success);
  
  console.log(`✓ Tablas creadas: ${successful.length}/${results.length}`);
  if (failed.length > 0) {
    console.log(`✗ Fallidas: ${failed.map(f => f.table).join(', ')}`);
  }
  
  console.log('\nPara ver las tablas creadas:');
  console.log('  npx @insforge/cli db tables');
}

main().catch(console.error);