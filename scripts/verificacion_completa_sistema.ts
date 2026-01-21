/**
 * Verificación Completa del Sistema DobackSoft
 * Fecha: 16 de enero de 2026
 */

import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import * as http from 'http';

const prisma = new PrismaClient();

interface VerificationResult {
    category: string;
    status: 'OK' | 'ERROR' | 'WARNING';
    message: string;
    details?: string[];
}

const results: VerificationResult[] = [];

async function verificarPrisma(): Promise<void> {
    console.log('\n1️⃣ VERIFICANDO PRISMA CLIENT...');
    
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
        console.log('   ✅ Prisma Client generado correctamente');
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
        console.log('   ❌ Prisma Client incompleto');
    }

    // Verificar conexión a BD
    try {
        await prisma.$queryRaw`SELECT 1`;
        results.push({
            category: 'Base de Datos',
            status: 'OK',
            message: 'Conexión a PostgreSQL exitosa'
        });
        console.log('   ✅ Conexión a base de datos exitosa');
    } catch (error: any) {
        results.push({
            category: 'Base de Datos',
            status: 'ERROR',
            message: `Error conectando a base de datos: ${error.message}`
        });
        console.log('   ❌ Error conectando a base de datos');
    }
}

async function verificarBackend(): Promise<void> {
    console.log('\n2️⃣ VERIFICANDO BACKEND...');
    
    return new Promise((resolve) => {
        const req = http.get('http://localhost:9998/health', { timeout: 5000 }, (res) => {
            if (res.statusCode === 200) {
                results.push({
                    category: 'Backend',
                    status: 'OK',
                    message: 'Backend respondiendo correctamente (puerto 9998)'
                });
                console.log('   ✅ Backend respondiendo correctamente');
            } else {
                results.push({
                    category: 'Backend',
                    status: 'ERROR',
                    message: `Backend respondió con código ${res.statusCode}`
                });
                console.log(`   ❌ Backend respondió con código ${res.statusCode}`);
            }
            resolve();
        });

        req.on('error', (error: any) => {
            results.push({
                category: 'Backend',
                status: 'ERROR',
                message: `Backend no responde: ${error.message}`
            });
            console.log(`   ❌ Backend no responde: ${error.message}`);
            resolve();
        });

        req.on('timeout', () => {
            req.destroy();
            results.push({
                category: 'Backend',
                status: 'ERROR',
                message: 'Timeout al conectar con backend'
            });
            console.log('   ❌ Timeout al conectar con backend');
            resolve();
        });
    });
}

async function verificarFrontend(): Promise<void> {
    console.log('\n3️⃣ VERIFICANDO FRONTEND...');
    
    return new Promise((resolve) => {
        const req = http.get('http://localhost:5174', { timeout: 5000 }, (res) => {
            if (res.statusCode === 200) {
                results.push({
                    category: 'Frontend',
                    status: 'OK',
                    message: 'Frontend respondiendo correctamente (puerto 5174)'
                });
                console.log('   ✅ Frontend respondiendo correctamente');
            } else {
                results.push({
                    category: 'Frontend',
                    status: 'WARNING',
                    message: `Frontend respondió con código ${res.statusCode}`
                });
                console.log(`   ⚠️  Frontend respondió con código ${res.statusCode}`);
            }
            resolve();
        });

        req.on('error', (error: any) => {
            results.push({
                category: 'Frontend',
                status: 'WARNING',
                message: `Frontend no responde: ${error.message}`
            });
            console.log(`   ⚠️  Frontend no responde (puede estar iniciando)`);
            resolve();
        });

        req.on('timeout', () => {
            req.destroy();
            results.push({
                category: 'Frontend',
                status: 'WARNING',
                message: 'Timeout al conectar con frontend'
            });
            console.log('   ⚠️  Timeout al conectar con frontend');
            resolve();
        });
    });
}

function verificarArchivos(): void {
    console.log('\n4️⃣ VERIFICANDO ARCHIVOS CLAVE...');
    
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
            console.log(`   ✅ ${archivo}`);
        } else {
            archivosFaltantes.push(archivo);
            console.log(`   ❌ ${archivo} (NO ENCONTRADO)`);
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
    console.log('\n5️⃣ VERIFICANDO INGESTION SERVICE...');
    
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
        console.log(`   ✅ IngestionService disponible`);
        console.log(`   ✅ FileWatcher: ${status.isWatching ? 'Activo' : 'Inactivo'}`);
        console.log(`   ✅ Auto-proceso: ${status.autoProcess ? 'Habilitado' : 'Deshabilitado'}`);
    } catch (error: any) {
        results.push({
            category: 'Ingestion Service',
            status: 'ERROR',
            message: `Error cargando IngestionService: ${error.message}`
        });
        console.log(`   ❌ Error cargando IngestionService`);
    }
}

async function verificarEndpoints(): Promise<void> {
    console.log('\n6️⃣ VERIFICANDO ENDPOINTS...');
    
    const endpoints = [
        { path: '/health', method: 'GET', public: true },
        { path: '/api/ingestion/filewatcher/status', method: 'GET', public: false }
    ];

    for (const endpoint of endpoints) {
        await new Promise((resolve) => {
            const req = http.get(`http://localhost:9998${endpoint.path}`, { timeout: 3000 }, (res) => {
                if (res.statusCode === 200 || (res.statusCode === 401 && !endpoint.public)) {
                    console.log(`   ✅ ${endpoint.method} ${endpoint.path} disponible`);
                } else {
                    console.log(`   ⚠️  ${endpoint.method} ${endpoint.path} respondió con ${res.statusCode}`);
                }
                resolve(undefined);
            });

            req.on('error', () => {
                console.log(`   ❌ ${endpoint.method} ${endpoint.path} no responde`);
                resolve(undefined);
            });

            req.on('timeout', () => {
                req.destroy();
                console.log(`   ⚠️  ${endpoint.method} ${endpoint.path} timeout`);
                resolve(undefined);
            });
        });
    }
}

async function verificarBaseDatos(): Promise<void> {
    console.log('\n7️⃣ VERIFICANDO BASE DE DATOS...');
    
    try {
        // Verificar organizaciones
        const orgCount = await prisma.organization.count();
        console.log(`   ✅ Organizaciones en BD: ${orgCount}`);
        
        // Verificar sesiones
        const sessionCount = await prisma.session.count();
        console.log(`   ✅ Sesiones en BD: ${sessionCount}`);
        
        // Verificar jobs de ingesta (puede no existir la tabla)
        try {
            const jobCount = await prisma.$queryRaw<Array<{ count: bigint }>>`
                SELECT COUNT(*)::bigint as count FROM "IngestionJob"
            `;
            console.log(`   ✅ Jobs de ingesta: ${Number(jobCount[0].count)}`);
        } catch (error: any) {
            if (error.message?.includes('does not exist') || error.code === 'P2021' || error.message?.includes('Unknown model')) {
                console.log(`   ⚠️  Tabla IngestionJob no existe (normal si no se ha usado ingesta)`);
            } else {
                console.log(`   ⚠️  Error consultando IngestionJob: ${error.message}`);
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
        console.log(`   ❌ Error consultando BD: ${error.message}`);
    }
}

async function main() {
    console.log('\n🔍 VERIFICACIÓN COMPLETA DEL SISTEMA DOBACKSOFT\n');
    console.log('='.repeat(60));

    await verificarPrisma();
    await verificarBackend();
    await verificarFrontend();
    verificarArchivos();
    await verificarIngestionService();
    await verificarEndpoints();
    await verificarBaseDatos();

    // Resumen
    console.log('\n' + '='.repeat(60));
    console.log('\n📊 RESUMEN DE VERIFICACIÓN\n');

    const ok = results.filter(r => r.status === 'OK').length;
    const errors = results.filter(r => r.status === 'ERROR').length;
    const warnings = results.filter(r => r.status === 'WARNING').length;

    results.forEach(result => {
        const icon = result.status === 'OK' ? '✅' : result.status === 'ERROR' ? '❌' : '⚠️';
        const color = result.status === 'OK' ? '\x1b[32m' : result.status === 'ERROR' ? '\x1b[31m' : '\x1b[33m';
        console.log(`${color}${icon} ${result.category}: ${result.message}\x1b[0m`);
        if (result.details) {
            result.details.forEach(detail => {
                console.log(`   - ${detail}`);
            });
        }
    });

    console.log(`\n📈 Estadísticas:`);
    console.log(`   ✅ OK: ${ok}`);
    console.log(`   ❌ ERROR: ${errors}`);
    console.log(`   ⚠️  WARNING: ${warnings}`);

    if (errors === 0) {
        console.log(`\n✅ Sistema funcionando correctamente\n`);
    } else {
        console.log(`\n⚠️  Se encontraron ${errors} error(es) que requieren atención\n`);
    }

    await prisma.$disconnect();
}

main().catch(console.error);
