/**
 * Script para crear las tablas de observabilidad
 * Ejecutar con: npx ts-node backend/src/scripts/create-observability-tables.ts
 */

import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

const migrationStatements = [
    // Tabla de métricas
    `CREATE TABLE IF NOT EXISTS "metrics" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "name" TEXT NOT NULL,
        "value" DOUBLE PRECISION NOT NULL,
        "type" TEXT NOT NULL,
        "labels" JSONB,
        "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "organizationId" TEXT
    )`,
    `CREATE INDEX IF NOT EXISTS "metrics_name_timestamp_idx" ON "metrics"("name", "timestamp")`,
    `CREATE INDEX IF NOT EXISTS "metrics_organizationId_timestamp_idx" ON "metrics"("organizationId", "timestamp")`,
    
    // Tabla de agregaciones de métricas
    `CREATE TABLE IF NOT EXISTS "metric_aggregations" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "name" TEXT NOT NULL,
        "period" TEXT NOT NULL,
        "p50" DOUBLE PRECISION NOT NULL,
        "p95" DOUBLE PRECISION NOT NULL,
        "p99" DOUBLE PRECISION NOT NULL,
        "avg" DOUBLE PRECISION NOT NULL,
        "min" DOUBLE PRECISION NOT NULL,
        "max" DOUBLE PRECISION NOT NULL,
        "count" INTEGER NOT NULL,
        "timestamp" TIMESTAMP(3) NOT NULL,
        "organizationId" TEXT
    )`,
    `CREATE INDEX IF NOT EXISTS "metric_aggregations_name_period_timestamp_idx" ON "metric_aggregations"("name", "period", "timestamp")`,
    
    // Tabla de logs de aplicación
    `CREATE TABLE IF NOT EXISTS "application_logs" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "level" TEXT NOT NULL,
        "message" TEXT NOT NULL,
        "context" JSONB,
        "requestId" TEXT,
        "userId" TEXT,
        "organizationId" TEXT,
        "route" TEXT,
        "method" TEXT,
        "statusCode" INTEGER,
        "duration" INTEGER,
        "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS "application_logs_level_timestamp_idx" ON "application_logs"("level", "timestamp")`,
    `CREATE INDEX IF NOT EXISTS "application_logs_organizationId_timestamp_idx" ON "application_logs"("organizationId", "timestamp")`,
    `CREATE INDEX IF NOT EXISTS "application_logs_requestId_idx" ON "application_logs"("requestId")`,
    
    // Tabla de eventos de error
    `CREATE TABLE IF NOT EXISTS "error_events" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "message" TEXT NOT NULL,
        "stack" TEXT,
        "type" TEXT NOT NULL,
        "route" TEXT,
        "method" TEXT,
        "userId" TEXT,
        "organizationId" TEXT,
        "userAgent" TEXT,
        "ipAddress" TEXT,
        "context" JSONB,
        "firstSeen" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "lastSeen" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "count" INTEGER NOT NULL DEFAULT 1,
        "resolved" BOOLEAN NOT NULL DEFAULT false
    )`,
    `CREATE INDEX IF NOT EXISTS "error_events_organizationId_lastSeen_idx" ON "error_events"("organizationId", "lastSeen")`,
    `CREATE INDEX IF NOT EXISTS "error_events_resolved_lastSeen_idx" ON "error_events"("resolved", "lastSeen")`,
    
    // Tabla de Web Vitals
    `CREATE TABLE IF NOT EXISTS "web_vitals" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "name" TEXT NOT NULL,
        "value" DOUBLE PRECISION NOT NULL,
        "route" TEXT,
        "userId" TEXT,
        "organizationId" TEXT,
        "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS "web_vitals_name_timestamp_idx" ON "web_vitals"("name", "timestamp")`,
    `CREATE INDEX IF NOT EXISTS "web_vitals_organizationId_timestamp_idx" ON "web_vitals"("organizationId", "timestamp")`,
    
    // Tabla de alertas de performance
    `CREATE TABLE IF NOT EXISTS "performance_alerts" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "type" TEXT NOT NULL,
        "severity" TEXT NOT NULL,
        "message" TEXT NOT NULL,
        "metric" TEXT NOT NULL,
        "threshold" DOUBLE PRECISION NOT NULL,
        "currentValue" DOUBLE PRECISION NOT NULL,
        "organizationId" TEXT,
        "acknowledged" BOOLEAN NOT NULL DEFAULT false,
        "resolved" BOOLEAN NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "resolvedAt" TIMESTAMP(3)
    )`,
    `CREATE INDEX IF NOT EXISTS "performance_alerts_organizationId_resolved_createdAt_idx" ON "performance_alerts"("organizationId", "resolved", "createdAt")`
];

async function createObservabilityTables() {
    try {
        logger.info('🚀 Creando tablas de observabilidad...');

        // Ejecutar cada sentencia SQL individualmente
        for (const statement of migrationStatements) {
            try {
                await prisma.$executeRawUnsafe(statement);
                logger.debug(`✅ Ejecutado: ${statement.substring(0, 50)}...`);
            } catch (error: unknown) {
                // Si la tabla/índice ya existe, ignorar el error
                const pgError = error as { message?: string; code?: string };
                if (pgError.message?.includes('already exists') || pgError.code === '42P07') {
                    logger.debug(`⚠️ Ya existe: ${statement.substring(0, 50)}...`);
                } else {
                    throw error;
                }
            }
        }

        logger.info('✅ Tablas de observabilidad creadas exitosamente');

        // Verificar que las tablas existen
        const tables = await prisma.$queryRawUnsafe(`
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public' 
            AND table_name IN ('metrics', 'metric_aggregations', 'application_logs', 'error_events', 'web_vitals', 'performance_alerts')
            ORDER BY table_name;
        `);

        logger.info('📊 Tablas verificadas:', tables);

    } catch (error: unknown) {
        logger.error('❌ Error creando tablas de observabilidad:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar si se llama directamente
if (require.main === module) {
    createObservabilityTables()
        .then(() => {
            logger.info('✅ Script completado');
            process.exit(0);
        })
        .catch((error) => {
            logger.error('❌ Error en script:', error);
            process.exit(1);
        });
}

export { createObservabilityTables };
