/**
 * Verificación Completa del Sistema DobackSoft
 * Fecha: 16 de enero de 2026
 */

import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import * as http from 'http';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

interface VerificationResult {
    category: string;
    status: 'OK' | 'ERROR' | 'WARNING';
    message: string;
    details?: string[];
}

const results: VerificationResult[] = [];

async function verificarPrisma(): Promise<void> {
    logger.info('\n1️⃣ VERIFICANDO PRISMA CLIENT...');
    
    const prismaIndex = fs.existsSync(path.join(process.cwd(), 'node_modules', '.prisma', 'client', 'index.js'));
    const prismaEngine = fs.existsSync(path.join(process.cwd(), 'node_modules', '.prisma', 'client', 'query_engine-windows.dll.node'));
    const prismaSchema = fs.existsSync(path.join(process.cwd(), 'prisma', 'schema.prisma'));

    if (prismaIndex && prismaEngine && prismaSchema) {
        results.push({
            category: 'Prisma Client',
            status: 'OK',
            message: 'Prisma Client generado correctamente',
            details: ['index.js encontrado', 'query_engine encontrado', 'schema.prisma encontrado']
        });
        logger.info('   ✅ Prisma Client generado correctamente');
    } else {
        results.push({
            category: 'Prisma Client',
            status: 'ERROR',
            message: 'Prisma Client incompleto',
            details: [
                prismaIndex ? 'index.js: OK' : 'index.js: FALTANTE',
                prismaEngine ? 'query_engine: OK' : 'query_engine: FALTANTE',
                prismaSchema ? 'schema.prisma: OK' : 'schema.prisma: FALTANTE'
            ]
        });
        logger.info('   ❌ Prisma Client incompleto');
    }

    // Verificar conexión a BD
    try {
        await prisma.$queryRaw`SELECT 1`;
        results.push({
            category: 'Base de Datos',
            status: 'OK',
            message: 'Conexión a PostgreSQL exitosa'
        });
        logger.info('   ✅ Conexión a base de datos exitosa');
    } catch (error: any) {
        results.push({
            category: 'Base de Datos',
            status: 'ERROR',
            message: `Error conectando a base de datos: ${error.message}`
        });
        logger.info('   ❌ Error conectando a base de datos');
    }
}

async function verificarBackend(): Promise<void> {
    logger.info('\n2️⃣ VERIFICANDO BACKEND...');
    
    return new Promise((resolve) => {
        const req = http.get('http://localhost:9998/health', { timeout: 5000 }, (res) => {
            if (res.statusCode === 200) {
                results.push({
                    category: 'Backend',
                    status: 'OK',
                    message: 'Backend respondiendo correctamente (puerto 9998)'
                });
                logger.info('   ✅ Backend respondiendo correctamente');
            } else {
                results.push({
                    category: 'Backend',
                    status: 'ERROR',
                    message: `Backend respondió con código ${res.statusCode}`
                });
                logger.info(`   ❌ Backend respondió con código ${res.statusCode}`);
            }
            resolve();
        });

        req.on('error', (error: any) => {
            results.push({
                category: 'Backend',
                status: 'ERROR',
                message: `Backend no responde: ${error.message}`
            });
            logger.info(`   ❌ Backend no responde: ${error.message}`);
            resolve();
        });

        req.on('timeout', () => {
            req.destroy();
            results.push({
                category: 'Backend',
                status: 'ERROR',
                message: 'Timeout al conectar con backend'
            });
            logger.info('   ❌ Timeout al conectar con backend');
            resolve();
        });
    });
}

async function verificarFrontend(): Promise<void> {
    logger.info('\n3️⃣ VERIFICANDO FRONTEND...');
    
    return new Promise((resolve) => {
        const req = http.get('http://localhost:5174', { timeout: 5000 }, (res) => {
            if (res.statusCode === 200) {
                results.push({
                    category: 'Frontend',
                    status: 'OK',
                    message: 'Frontend respondiendo correctamente (puerto 5174)'
                });
                logger.info('   ✅ Frontend respondiendo correctamente');
            } else {
                results.push({
                    category: 'Frontend',
                    status: 'WARNING',
                    message: `Frontend respondió con código ${res.statusCode}`
                });
                logger.info(`   ⚠️  Frontend respondió con código ${res.statusCode}`);
            }
            resolve();
        });

        req.on('error', (error: any) => {
            results.push({
                category: 'Frontend',
                status: 'WARNING',
                message: `Frontend no responde: ${error.message}`
            });
            logger.info(`   ⚠️  Frontend no responde (puede estar iniciando)`);
            resolve();
        });

        req.on('timeout', () => {
            req.destroy();
            results.push({
                category: 'Frontend',
                status: 'WARNING',
                message: 'Timeout al conectar con frontend'
            });
            logger.info('   ⚠️  Timeout al conectar con frontend');
            resolve();
        });
    });
}

function verificarArchivos(): void {
    logger.info('\n4️⃣ VERIFICANDO ARCHIVOS CLAVE...');
    
    const archivos = [
        'backend/src/services/IngestionService.ts',
        'backend/src/services/FileWatcherService.ts',
        'backend/src/routes/ingestion.ts',
        'frontend/src/pages/IngestionDashboard.tsx',
        'backend/src/index.ts',
        'backend/src/cron/index.ts',
        'backend/src/lib/prisma.ts'
    ];

    const archivosEncontrados: string[] = [];
    const archivosFaltantes: string[] = [];

    archivos.forEach(archivo => {
        const ruta = path.join(process.cwd(), archivo);
        if (fs.existsSync(ruta)) {
            archivosEncontrados.push(archivo);
            logger.info(`   ✅ ${archivo}`);
        } else {
            archivosFaltantes.push(archivo);
            logger.info(`   ❌ ${archivo} (NO ENCONTRADO)`);
        }
    });

    if (archivosFaltantes.length === 0) {
        results.push({
            category: 'Archivos Clave',
            status: 'OK',
            message: `Todos los archivos encontrados (${archivosEncontrados.length})`
        });
    } else {
        results.push({
            category: 'Archivos Clave',
            status: 'ERROR',
            message: `${archivosFaltantes.length} archivo(s) faltante(s)`,
            details: archivosFaltantes
        });
    }
}

async function verificarIngestionService(): Promise<void> {
    logger.info('\n5️⃣ VERIFICANDO INGESTION SERVICE...');
    
    try {
        const { ingestionService } = await import('../backend/src/services/IngestionService');
        const status = ingestionService.getFileWatcherStatus();
        
        results.push({
            category: 'Ingestion Service',
            status: 'OK',
            message: 'IngestionService disponible',
            details: [
                `FileWatcher: ${status.isWatching ? 'Activo' : 'Inactivo'}`,
                `Auto-proceso: ${status.autoProcess ? 'Habilitado' : 'Deshabilitado'}`
            ]
        });
        logger.info(`   ✅ IngestionService disponible`);
        logger.info(`   ✅ FileWatcher: ${status.isWatching ? 'Activo' : 'Inactivo'}`);
        logger.info(`   ✅ Auto-proceso: ${status.autoProcess ? 'Habilitado' : 'Deshabilitado'}`);
    } catch (error: any) {
        results.push({
            category: 'Ingestion Service',
            status: 'ERROR',
            message: `Error cargando IngestionService: ${error.message}`
        });
        logger.info(`   ❌ Error cargando IngestionService`);
    }
}

async function verificarEndpoints(): Promise<void> {
    logger.info('\n6️⃣ VERIFICANDO ENDPOINTS...');
    
    const endpoints = [
        { path: '/health', method: 'GET', public: true },
        { path: '/api/ingestion/filewatcher/status', method: 'GET', public: false }
    ];

    for (const endpoint of endpoints) {
        await new Promise((resolve) => {
            const req = http.get(`http://localhost:9998${endpoint.path}`, { timeout: 3000 }, (res) => {
                if (res.statusCode === 200 || (res.statusCode === 401 && !endpoint.public)) {
                    logger.info(`   ✅ ${endpoint.method} ${endpoint.path} disponible`);
                } else {
                    logger.info(`   ⚠️  ${endpoint.method} ${endpoint.path} respondió con ${res.statusCode}`);
                }
                resolve(undefined);
            });

            req.on('error', () => {
                logger.info(`   ❌ ${endpoint.method} ${endpoint.path} no responde`);
                resolve(undefined);
            });

            req.on('timeout', () => {
                req.destroy();
                logger.info(`   ⚠️  ${endpoint.method} ${endpoint.path} timeout`);
                resolve(undefined);
            });
        });
    }
}

async function verificarBaseDatos(): Promise<void> {
    logger.info('\n7️⃣ VERIFICANDO BASE DE DATOS...');
    
    try {
        // Verificar organizaciones
        const orgCount = await prisma.organization.count();
        logger.info(`   ✅ Organizaciones en BD: ${orgCount}`);
        
        // Verificar sesiones
        const sessionCount = await prisma.session.count();
        logger.info(`   ✅ Sesiones en BD: ${sessionCount}`);
        
        // Verificar jobs de ingesta (puede no existir la tabla)
        try {
            const jobCount = await prisma.$queryRaw<Array<{ count: bigint }>>`
                SELECT COUNT(*)::bigint as count FROM "IngestionJob"
            `;
            logger.info(`   ✅ Jobs de ingesta: ${Number(jobCount[0].count)}`);
        } catch (error: any) {
            if (error.message?.includes('does not exist') || error.code === 'P2021' || error.message?.includes('Unknown model')) {
                logger.info(`   ⚠️  Tabla IngestionJob no existe (normal si no se ha usado ingesta)`);
            } else {
                logger.info(`   ⚠️  Error consultando IngestionJob: ${error.message}`);
            }
        }
        
        results.push({
            category: 'Base de Datos - Datos',
            status: 'OK',
            message: `BD accesible: ${orgCount} organizaciones, ${sessionCount} sesiones`
        });
    } catch (error: any) {
        results.push({
            category: 'Base de Datos - Datos',
            status: 'ERROR',
            message: `Error consultando BD: ${error.message}`
        });
        logger.info(`   ❌ Error consultando BD: ${error.message}`);
    }
}

async function main() {
    logger.info('\n🔍 VERIFICACIÓN COMPLETA DEL SISTEMA DOBACKSOFT\n');
    logger.info('='.repeat(60));

    await verificarPrisma();
    await verificarBackend();
    await verificarFrontend();
    verificarArchivos();
    await verificarIngestionService();
    await verificarEndpoints();
    await verificarBaseDatos();

    // Resumen
    logger.info('\n' + '='.repeat(60));
    logger.info('\n📊 RESUMEN DE VERIFICACIÓN\n');

    const ok = results.filter(r => r.status === 'OK').length;
    const errors = results.filter(r => r.status === 'ERROR').length;
    const warnings = results.filter(r => r.status === 'WARNING').length;

    results.forEach(result => {
        const icon = result.status === 'OK' ? '✅' : result.status === 'ERROR' ? '❌' : '⚠️';
        const color = result.status === 'OK' ? '\x1b[32m' : result.status === 'ERROR' ? '\x1b[31m' : '\x1b[33m';
        logger.info(`${color}${icon} ${result.category}: ${result.message}\x1b[0m`);
        if (result.details) {
            result.details.forEach(detail => {
                logger.info(`   - ${detail}`);
            });
        }
    });

    logger.info(`\n📈 Estadísticas:`);
    logger.info(`   ✅ OK: ${ok}`);
    logger.info(`   ❌ ERROR: ${errors}`);
    logger.info(`   ⚠️  WARNING: ${warnings}`);

    if (errors === 0) {
        logger.info(`\n✅ Sistema funcionando correctamente\n`);
    } else {
        logger.info(`\n⚠️  Se encontraron ${errors} error(es) que requieren atención\n`);
    }

    await prisma.$disconnect();
}

main().catch(logger.error);
