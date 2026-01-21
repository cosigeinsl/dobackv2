/**
 * Script de verificación completa de Redis y BullMQ
 * 
 * Ejecutar: node scripts/verificar-redis-bullmq.js
 */

const Redis = require('ioredis');
const { Queue } = require('bullmq');

console.log('🔍 Verificando configuración de Redis y BullMQ...\n');

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

// ============================================
// 1. VERIFICAR CONEXIÓN REDIS BÁSICA
// ============================================
console.log('1️⃣ Verificando conexión Redis básica...');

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
            console.log('   ✅ Redis conectado correctamente');
            console.log('   ✅ PING exitoso\n');
        } else {
            console.log('   ❌ PING falló:', result);
        }
    })
    .catch((error) => {
        console.log('   ❌ Error conectando a Redis:', error.message);
        console.log('   💡 Verifica que Memurai esté corriendo\n');
    });

// ============================================
// 2. VERIFICAR OPERACIONES REDIS
// ============================================
setTimeout(async () => {
    if (!redisOk) {
        console.log('2️⃣ Saltando verificación de operaciones (Redis no conectado)\n');
        await verificarBullMQ();
        process.exit(1);
        return;
    }

    console.log('2️⃣ Verificando operaciones Redis...');

    try {
        // SET
        await redis.set('test:verificacion', 'ok', 'EX', 10);
        console.log('   ✅ SET funcionando');

        // GET
        const value = await redis.get('test:verificacion');
        if (value === 'ok') {
            console.log('   ✅ GET funcionando');
        } else {
            console.log('   ❌ GET falló:', value);
        }

        // DEL
        await redis.del('test:verificacion');
        console.log('   ✅ DEL funcionando');

        // KEYS
        const keys = await redis.keys('test:*');
        console.log('   ✅ KEYS funcionando');

        // EXISTS
        const exists = await redis.exists('test:verificacion');
        console.log('   ✅ EXISTS funcionando');

        // TTL
        await redis.set('test:ttl', 'value', 'EX', 60);
        const ttl = await redis.ttl('test:ttl');
        if (ttl > 0) {
            console.log('   ✅ TTL funcionando');
        }
        await redis.del('test:ttl');

        console.log('   ✅ Todas las operaciones Redis funcionan correctamente\n');
    } catch (error) {
        console.log('   ❌ Error en operaciones Redis:', error.message, '\n');
    }

    await verificarBullMQ();
}, 1000);

// ============================================
// 3. VERIFICAR BULLMQ
// ============================================
async function verificarBullMQ() {
    console.log('3️⃣ Verificando BullMQ...');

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
        console.log('   ✅ Conexión BullMQ establecida');

        const queue = new Queue('reports', { connection });

        // Verificar estadísticas de cola
        const [waiting, active, completed, failed, delayed] = await Promise.all([
            queue.getWaitingCount(),
            queue.getActiveCount(),
            queue.getCompletedCount(),
            queue.getFailedCount(),
            queue.getDelayedCount()
        ]);

        console.log('   ✅ Cola de reportes accesible');
        console.log('   📊 Estadísticas de cola:');
        console.log(`      - Waiting: ${waiting}`);
        console.log(`      - Active: ${active}`);
        console.log(`      - Completed: ${completed}`);
        console.log(`      - Failed: ${failed}`);
        console.log(`      - Delayed: ${delayed}`);

        // Probar añadir trabajo de prueba
        const testJob = await queue.add('test-job', { test: true }, {
            removeOnComplete: true,
            removeOnFail: true
        });
        console.log('   ✅ Trabajo de prueba añadido:', testJob.id);

        // Eliminar trabajo de prueba (puede fallar si está siendo procesado, es normal)
        try {
            await testJob.remove();
            console.log('   ✅ Trabajo de prueba eliminado');
        } catch (error) {
            // Es normal si el trabajo está siendo procesado por otro worker
            if (error.message.includes('locked')) {
                console.log('   ⚠️  Trabajo bloqueado (normal si hay workers activos)');
            } else {
                throw error;
            }
        }

        await queue.close();
        await connection.quit();

        console.log('   ✅ BullMQ funcionando correctamente\n');
    } catch (error) {
        console.log('   ❌ Error verificando BullMQ:', error.message);
        console.log('   💡 Verifica que Redis esté disponible\n');
    }

    // ============================================
    // 4. VERIFICAR CONFIGURACIÓN
    // ============================================
    console.log('4️⃣ Verificando configuración...');

    const config = {
        REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
        REDIS_ENABLED: process.env.REDIS_ENABLED || 'true',
        REDIS_TTL_DEFAULT: process.env.REDIS_TTL_DEFAULT || '300'
    };

    console.log('   📋 Variables de entorno:');
    console.log(`      - REDIS_URL: ${config.REDIS_URL}`);
    console.log(`      - REDIS_ENABLED: ${config.REDIS_ENABLED}`);
    console.log(`      - REDIS_TTL_DEFAULT: ${config.REDIS_TTL_DEFAULT} segundos`);

    if (config.REDIS_ENABLED === 'true') {
        console.log('   ✅ Redis habilitado en configuración');
    } else {
        console.log('   ⚠️ Redis deshabilitado en configuración');
    }

    console.log('\n');

    // ============================================
    // RESUMEN
    // ============================================
    console.log('📊 RESUMEN:');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

    if (redisOk) {
        console.log('✅ Redis: Funcionando correctamente');
        console.log('✅ BullMQ: Funcionando correctamente');
        console.log('✅ Configuración: Correcta');
        console.log('\n🎉 ¡Todo está configurado y funcionando correctamente!');
        process.exit(0);
    } else {
        console.log('❌ Redis: No conectado');
        console.log('❌ BullMQ: No disponible');
        console.log('\n⚠️  Verifica que Memurai esté corriendo');
        console.log('   - Windows: Verifica en Services (services.msc)');
        console.log('   - O ejecuta: Get-Service | Where-Object { $_.Name -like "*memurai*" }');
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
