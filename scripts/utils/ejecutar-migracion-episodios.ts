/**
 * Script para ejecutar migración de episodios y dedupeKey
 * 
 * Ejecuta la migración que añade el campo dedupeKey y cambia el constraint
 * de stability_events para soportar el detector event-based.
 * 
 * Uso: npx ts-node scripts/utils/ejecutar-migracion-episodios.ts
 */

import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const { logger } = require('./logger');
const prisma = new PrismaClient();

async function executeMigration() {
    logger.info('\n🔄 Ejecutando migración: Add Episode Fields and DedupeKey\n');

    try {
        await prisma.$connect();
        logger.info('✅ Conectado a la base de datos\n');

        // Ejecutar la migración paso a paso
        logger.info('📝 Ejecutando migración SQL...\n');

        // 1. Añadir campo dedupeKey si no existe
        logger.info('  1. Añadiendo campo dedupeKey...');
        await prisma.$executeRawUnsafe(`
            DO $$ 
            BEGIN
                IF NOT EXISTS (
                    SELECT 1 
                    FROM information_schema.columns 
                    WHERE table_name = 'stability_events' 
                    AND column_name = 'dedupeKey'
                ) THEN
                    ALTER TABLE stability_events 
                    ADD COLUMN "dedupeKey" TEXT;
                    
                    RAISE NOTICE 'Campo dedupeKey añadido exitosamente';
                ELSE
                    RAISE NOTICE 'Campo dedupeKey ya existe, no se aplica cambio';
                END IF;
            END $$;
        `);
        logger.info('     ✅ Campo dedupeKey verificado\n');

        // 2. Eliminar constraint antiguo si existe
        logger.info('  2. Eliminando constraint antiguo...');
        await prisma.$executeRawUnsafe(`
            DO $$ 
            BEGIN
                IF EXISTS (
                    SELECT 1 
                    FROM information_schema.table_constraints 
                    WHERE constraint_name = 'unique_event_per_session' 
                    AND table_name = 'stability_events'
                ) THEN
                    ALTER TABLE stability_events 
                    DROP CONSTRAINT unique_event_per_session;
                    
                    RAISE NOTICE 'Constraint unique_event_per_session eliminado';
                ELSE
                    RAISE NOTICE 'Constraint unique_event_per_session no existe';
                END IF;
            END $$;
        `);
        logger.info('     ✅ Constraint antiguo verificado\n');

        // 3. Crear índice en dedupeKey si no existe
        logger.info('  3. Creando índice en dedupeKey...');
        await prisma.$executeRawUnsafe(`
            DO $$ 
            BEGIN
                IF NOT EXISTS (
                    SELECT 1 
                    FROM pg_indexes 
                    WHERE indexname = 'idx_stability_events_dedupekey'
                ) THEN
                    CREATE INDEX idx_stability_events_dedupekey ON stability_events("dedupeKey");
                    RAISE NOTICE 'Índice creado exitosamente';
                ELSE
                    RAISE NOTICE 'Índice ya existe';
                END IF;
            END $$;
        `);
        logger.info('     ✅ Índice verificado\n');

        // 4. Crear nuevo constraint con dedupeKey
        logger.info('  4. Creando nuevo constraint...');
        await prisma.$executeRawUnsafe(`
            DO $$ 
            BEGIN
                IF NOT EXISTS (
                    SELECT 1 
                    FROM information_schema.table_constraints 
                    WHERE constraint_name = 'unique_event_per_session_dedup' 
                    AND table_name = 'stability_events'
                ) THEN
                    ALTER TABLE stability_events 
                    ADD CONSTRAINT unique_event_per_session_dedup 
                    UNIQUE (session_id, "dedupeKey");
                    
                    RAISE NOTICE 'Constraint unique_event_per_session_dedup creado exitosamente';
                ELSE
                    RAISE NOTICE 'Constraint unique_event_per_session_dedup ya existe';
                END IF;
            END $$;
        `);
        logger.info('     ✅ Constraint nuevo verificado\n');

        logger.info('✅ Migración ejecutada exitosamente\n');

        // Verificar que se aplicó correctamente
        logger.info('🔍 Verificando cambios...\n');

        // Verificar campo dedupeKey
        const columnCheck = await prisma.$queryRaw<Array<{ column_name: string }>>`
            SELECT column_name 
            FROM information_schema.columns 
            WHERE table_name = 'stability_events' 
            AND column_name = 'dedupeKey'
        `;

        if (columnCheck.length > 0) {
            logger.info('✅ Campo dedupeKey existe');
        } else {
            logger.info('❌ Campo dedupeKey NO existe');
        }

        // Verificar constraint nuevo
        const constraintCheck = await prisma.$queryRaw<Array<{ constraint_name: string; constraint_type: string }>>`
            SELECT constraint_name, constraint_type
            FROM information_schema.table_constraints 
            WHERE table_name = 'stability_events' 
            AND constraint_name = 'unique_event_per_session_dedup'
        `;

        if (constraintCheck.length > 0) {
            logger.info(`✅ Constraint ${constraintCheck[0].constraint_name} existe (${constraintCheck[0].constraint_type})`);
        } else {
            logger.info('❌ Constraint unique_event_per_session_dedup NO existe');
        }

        // Verificar índice
        const indexCheck = await prisma.$queryRaw<Array<{ indexname: string }>>`
            SELECT indexname
            FROM pg_indexes 
            WHERE tablename = 'stability_events' 
            AND indexname = 'idx_stability_events_dedupekey'
        `;

        if (indexCheck.length > 0) {
            logger.info(`✅ Índice ${indexCheck[0].indexname} existe`);
        } else {
            logger.info('❌ Índice idx_stability_events_dedupekey NO existe');
        }

        // Verificar constraint antiguo (debe estar eliminado)
        const oldConstraintCheck = await prisma.$queryRaw<Array<{ constraint_name: string }>>`
            SELECT constraint_name
            FROM information_schema.table_constraints 
            WHERE table_name = 'stability_events' 
            AND constraint_name = 'unique_event_per_session'
        `;

        if (oldConstraintCheck.length === 0) {
            logger.info('✅ Constraint antiguo unique_event_per_session eliminado correctamente');
        } else {
            logger.info('⚠️  Constraint antiguo unique_event_per_session aún existe');
        }

        logger.info('\n✅ Migración completada y verificada\n');

    } catch (error: any) {
        logger.error('\n❌ Error ejecutando migración:', error.message);
        if (error.code) {
            logger.error('Código de error:', error.code);
        }
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar migración
executeMigration();
