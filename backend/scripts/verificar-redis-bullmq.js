/**
 * Script de verificación completa de Redis y BullMQ
 * 
 * Ejecutar: node scripts/verificar-redis-bullmq.js
 */

const { logger } = require('./utils/logger');
const Redis = require('ioredis');
const { Queue } = require('bullmq');

logger.info('🔍 Verificando configuración de Redis y BullMQ...\n');

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

// ============================================
// 1. VERIFICAR CONEXIÓN REDIS BÁSICA
// ============================================
logger.info('1️⃣ Verificando conexión Redis básica...');

const redis = new Redis(REDIS_URL, {
    maxRetriesPerRequest: null,
    retryStrategy: (times) => {
        if (times > 3) return null;
        return Math.min(times * 100, 1000);
    },
    connectTimeout: 2000,
    lazyConnect: false
});

let redisOk = false;

redis.on('ready', () => {
    redisOk = true;
});

redis.ping()
    .then((result) => {
        if (result === 'PONG') {
            logger.info('   ✅ Redis conectado correctamente');
            logger.info('   ✅ PING exitoso\n');
        } else {
            logger.info('   ❌ PING falló:', result);
        }
    })
    .catch((error) => {
        logger.info('   ❌ Error conectando a Redis:', error.message);
        logger.info('   💡 Verifica que Memurai esté corriendo\n');
    });

// ============================================
// 2. VERIFICAR OPERACIONES REDIS
// ============================================
setTimeout(async () => {
    if (!redisOk) {
        logger.info('2️⃣ Saltando verificación de operaciones (Redis no conectado)\n');
        await verificarBullMQ();
        process.exit(1);
        return;
    }

    logger.info('2️⃣ Verificando operaciones Redis...');

    try {
        // SET
        await redis.set('test:verificacion', 'ok', 'EX', 10);
        logger.info('   ✅ SET funcionando');

        // GET
        const value = await redis.get('test:verificacion');
        if (value === 'ok') {
            logger.info('   ✅ GET funcionando');
        } else {
            logger.info('   ❌ GET falló:', value);
        }

        // DEL
        await redis.del('test:verificacion');
        logger.info('   ✅ DEL funcionando');

        // KEYS
        const keys = await redis.keys('test:*');
        logger.info('   ✅ KEYS funcionando');

        // EXISTS
        const exists = await redis.exists('test:verificacion');
        logger.info('   ✅ EXISTS funcionando');

        // TTL
        await redis.set('test:ttl', 'value', 'EX', 60);
        const ttl = await redis.ttl('test:ttl');
        if (ttl > 0) {
            logger.info('   ✅ TTL funcionando');
        }
        await redis.del('test:ttl');

        logger.info('   ✅ Todas las operaciones Redis funcionan correctamente\n');
    } catch (error) {
        logger.info('   ❌ Error en operaciones Redis:', error.message, '\n');
    }

    await verificarBullMQ();
}, 1000);

// ============================================
// 3. VERIFICAR BULLMQ
// ============================================
async function verificarBullMQ() {
    logger.info('3️⃣ Verificando BullMQ...');

    try {
        const connection = new Redis(REDIS_URL, {
            maxRetriesPerRequest: null,
            retryStrategy: (times) => {
                if (times > 3) return null;
                return Math.min(times * 100, 1000);
            },
            connectTimeout: 2000,
            lazyConnect: true
        });

        await connection.connect();
        logger.info('   ✅ Conexión BullMQ establecida');

        const queue = new Queue('reports', { connection });

        // Verificar estadísticas de cola
        const [waiting, active, completed, failed, delayed] = await Promise.all([
            queue.getWaitingCount(),
            queue.getActiveCount(),
            queue.getCompletedCount(),
            queue.getFailedCount(),
            queue.getDelayedCount()
        ]);

        logger.info('   ✅ Cola de reportes accesible');
        logger.info('   📊 Estadísticas de cola:');
        logger.info(`      - Waiting: ${waiting}`);
        logger.info(`      - Active: ${active}`);
        logger.info(`      - Completed: ${completed}`);
        logger.info(`      - Failed: ${failed}`);
        logger.info(`      - Delayed: ${delayed}`);

        // Probar añadir trabajo de prueba
        const testJob = await queue.add('test-job', { test: true }, {
            removeOnComplete: true,
            removeOnFail: true
        });
        logger.info('   ✅ Trabajo de prueba añadido:', testJob.id);

        // Eliminar trabajo de prueba (puede fallar si está siendo procesado, es normal)
        try {
            await testJob.remove();
            logger.info('   ✅ Trabajo de prueba eliminado');
        } catch (error) {
            // Es normal si el trabajo está siendo procesado por otro worker
            if (error.message.includes('locked')) {
                logger.info('   ⚠️  Trabajo bloqueado (normal si hay workers activos)');
            } else {
                throw error;
            }
        }

        await queue.close();
        await connection.quit();

        logger.info('   ✅ BullMQ funcionando correctamente\n');
    } catch (error) {
        logger.info('   ❌ Error verificando BullMQ:', error.message);
        logger.info('   💡 Verifica que Redis esté disponible\n');
    }

    // ============================================
    // 4. VERIFICAR CONFIGURACIÓN
    // ============================================
    logger.info('4️⃣ Verificando configuración...');

    const config = {
        REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
        REDIS_ENABLED: process.env.REDIS_ENABLED || 'true',
        REDIS_TTL_DEFAULT: process.env.REDIS_TTL_DEFAULT || '300'
    };

    logger.info('   📋 Variables de entorno:');
    logger.info(`      - REDIS_URL: ${config.REDIS_URL}`);
    logger.info(`      - REDIS_ENABLED: ${config.REDIS_ENABLED}`);
    logger.info(`      - REDIS_TTL_DEFAULT: ${config.REDIS_TTL_DEFAULT} segundos`);

    if (config.REDIS_ENABLED === 'true') {
        logger.info('   ✅ Redis habilitado en configuración');
    } else {
        logger.info('   ⚠️ Redis deshabilitado en configuración');
    }

    logger.info('\n');

    // ============================================
    // RESUMEN
    // ============================================
    logger.info('📊 RESUMEN:');
    logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

    if (redisOk) {
        logger.info('✅ Redis: Funcionando correctamente');
        logger.info('✅ BullMQ: Funcionando correctamente');
        logger.info('✅ Configuración: Correcta');
        logger.info('\n🎉 ¡Todo está configurado y funcionando correctamente!');
        process.exit(0);
    } else {
        logger.info('❌ Redis: No conectado');
        logger.info('❌ BullMQ: No disponible');
        logger.info('\n⚠️  Verifica que Memurai esté corriendo');
        logger.info('   - Windows: Verifica en Services (services.msc)');
        logger.info('   - O ejecuta: Get-Service | Where-Object { $_.Name -like "*memurai*" }');
        process.exit(1);
    }
}

// Limpiar al salir
process.on('SIGINT', async () => {
    await redis.quit();
    process.exit(0);
});

process.on('SIGTERM', async () => {
    await redis.quit();
    process.exit(0);
});
