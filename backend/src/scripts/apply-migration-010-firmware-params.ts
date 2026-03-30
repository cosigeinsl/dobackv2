/**
 * Script para aplicar migración 010: Parámetros físicos del firmware
 * Fecha: 2026-01-15
 * Descripción: Añade campos para almacenar parámetros físicos del firmware a VehicleConfiguration
 */

import { readFileSync } from 'fs';
import { join } from 'path';
import pool from '../config/database';
import { logger } from '../utils/logger';

async function applyMigration() {
    try {
        logger.info('=== APLICAR MIGRACION 010: Parametros Fisicos del Firmware ===');

        // Leer archivo de migración
        const migrationPath = join(__dirname, '../../../database/migrations/010_add_firmware_physical_params.sql');
        logger.info(`Leyendo migracion desde: ${migrationPath}`);

        const migrationSQL = readFileSync(migrationPath, 'utf-8');
        logger.info('Archivo de migracion leido exitosamente');

        // Conectar a la base de datos
        logger.info('Conectando a la base de datos...');
        const client = await pool.connect();
        logger.info('Conexion establecida');

        try {
            // Ejecutar migración
            logger.info('Ejecutando migracion SQL...');
            await client.query(migrationSQL);
            logger.info('Migracion aplicada exitosamente');

            // Verificar que las columnas existen
            logger.info('Verificando columnas creadas...');
            const verifyQuery = `
                SELECT column_name, data_type, column_default
                FROM information_schema.columns
                WHERE table_name = 'VehicleConfiguration'
                AND column_name IN (
                    'cgHeight', 'trackWidth', 'wheelbase', 'wheelbaseFrontal', 'mass',
                    'coeff', 'alpha', 'alphav',
                    'k1', 'k2', 'k3', 'k4',
                    'firmwareVersion', 'calibrationDate'
                )
                ORDER BY column_name;
            `;

            const result = await client.query(verifyQuery);
            logger.info(`Columnas verificadas: ${result.rows.length} encontradas`);

            if (result.rows.length > 0) {
                logger.info('Columnas creadas:');
                result.rows.forEach(row => {
                    logger.info(`  - ${row.column_name} (${row.data_type})`);
                });
            }

            logger.info('=== MIGRACION COMPLETADA EXITOSAMENTE ===');
        } finally {
            client.release();
        }

        // Regenerar cliente Prisma
        logger.info('Regenerando cliente Prisma...');
        const { execSync } = require('child_process');
        const prismaPath = join(__dirname, '../../../prisma/schema.prisma');
        
        try {
            execSync(`npx prisma generate --schema=${prismaPath}`, {
                stdio: 'inherit',
                cwd: join(__dirname, '../../..')
            });
            logger.info('Cliente Prisma regenerado exitosamente');
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : String(error);
            logger.warn('Error al regenerar Prisma (puede continuar):', message);
        }

        logger.info('');
        logger.info('Proximos pasos:');
        logger.info('  1. Verificar que las columnas existen en VehicleConfiguration');
        logger.info('  2. Los valores por defecto ya estan aplicados');
        logger.info('  3. Reiniciar el backend si esta corriendo');

        process.exit(0);
    } catch (error: unknown) {
        logger.error('Error aplicando migracion:', error);
        logger.error('Stack:', error instanceof Error ? error.stack : String(error));
        process.exit(1);
    } finally {
        await pool.end();
    }
}

// Ejecutar migración
applyMigration();
