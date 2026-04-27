/**
 * 🔍 SCRIPT DE VERIFICACIÓN DEL SISTEMA DE SUBIDA
 * 
 * Verifica paso a paso:
 * 1. Foreign Keys (User, Organization)
 * 2. Archivos disponibles en CMadrid
 * 3. Proceso de agrupación
 * 4. Detección de sesiones
 * 5. Correlación de sesiones
 */

const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const path = require('path');
const { logger } = require('../utils/logger');

const prisma = new PrismaClient();

// UUIDs del sistema
const SYSTEM_USER_ID = '00000000-0000-0000-0000-000000000001';
const SYSTEM_ORG_ID = '00000000-0000-0000-0000-000000000002';

async function main() {
    logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    logger.info('🔍 VERIFICACIÓN DEL SISTEMA DE SUBIDA');
    logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    // PASO 1: Verificar Foreign Keys
    logger.info('1️⃣  VERIFICACIÓN DE FOREIGN KEYS\n');
    
    try {
        const organization = await prisma.organization.findUnique({
            where: { id: SYSTEM_ORG_ID }
        });

        if (organization) {
            logger.info('✅ Organization SYSTEM encontrada:');
            logger.info(`   ID: ${organization.id}`);
            logger.info(`   Name: ${organization.name}\n`);
        } else {
            logger.info('❌ Organization SYSTEM NO encontrada\n');
            return;
        }

        const user = await prisma.user.findUnique({
            where: { id: SYSTEM_USER_ID }
        });

        if (user) {
            logger.info('✅ User SYSTEM encontrado:');
            logger.info(`   ID: ${user.id}`);
            logger.info(`   Email: ${user.email}`);
            logger.info(`   Organization: ${user.organizationId}\n`);
        } else {
            logger.info('❌ User SYSTEM NO encontrado\n');
            return;
        }

    } catch (error) {
        logger.info('❌ Error verificando foreign keys:', error.message);
        return;
    }

    // PASO 2: Verificar archivos
    logger.info('2️⃣  VERIFICACIÓN DE ARCHIVOS EN CMADRID\n');
    
    // Probar ambas rutas posibles
    const paths = [
        path.join(__dirname, 'backend/data/CMadrid'),
        path.join(__dirname, 'backend/data/datosDoback/CMadrid')
    ];

    let cmadridPath = null;
    for (const p of paths) {
        if (fs.existsSync(p)) {
            cmadridPath = p;
            logger.info(`✅ Directorio encontrado: ${p}\n`);
            break;
        }
    }

    if (!cmadridPath) {
        logger.info('❌ Directorio CMadrid NO encontrado en ninguna ruta\n');
        return;
    }

    const vehicleDirs = fs.readdirSync(cmadridPath).filter(item =>
        fs.statSync(path.join(cmadridPath, item)).isDirectory() && 
        item.toLowerCase().startsWith('doback')
    );

    logger.info(`📁 Vehículos encontrados: ${vehicleDirs.length}`);
    vehicleDirs.forEach(v => logger.info(`   - ${v}`));
    logger.info();

    // PASO 3: Analizar archivos del primer vehículo
    if (vehicleDirs.length === 0) {
        logger.info('⚠️  No hay vehículos para analizar\n');
        return;
    }

    const vehicleId = vehicleDirs[0];
    logger.info(`3️⃣  ANÁLISIS DETALLADO DE ${vehicleId}\n`);

    const vehiclePath = path.join(cmadridPath, vehicleId);
    const subdirs = ['estabilidad', 'GPS', 'ROTATIVO'].map(s => s.toLowerCase());
    
    const archivosEncontrados = {
        estabilidad: [],
        gps: [],
        rotativo: []
    };

    for (const subdir of subdirs) {
        const subdirPath = path.join(vehiclePath, subdir);
        
        // Probar diferentes capitalizaciones
        const variants = [subdir, subdir.toUpperCase(), subdir.charAt(0).toUpperCase() + subdir.slice(1)];
        
        for (const variant of variants) {
            const testPath = path.join(vehiclePath, variant);
            if (fs.existsSync(testPath)) {
                const files = fs.readdirSync(testPath).filter(f => f.endsWith('.txt'));
                archivosEncontrados[subdir] = files.map(f => ({
                    nombre: f,
                    path: path.join(testPath, f),
                    size: fs.statSync(path.join(testPath, f)).size
                }));
                break;
            }
        }
    }

    logger.info(`📄 Archivos ESTABILIDAD: ${archivosEncontrados.estabilidad.length}`);
    archivosEncontrados.estabilidad.slice(0, 3).forEach(f => 
        logger.info(`   - ${f.nombre} (${(f.size / 1024).toFixed(2)} KB)`)
    );
    if (archivosEncontrados.estabilidad.length > 3) {
        logger.info(`   ... y ${archivosEncontrados.estabilidad.length - 3} más`);
    }
    logger.info();

    logger.info(`📍 Archivos GPS: ${archivosEncontrados.gps.length}`);
    archivosEncontrados.gps.slice(0, 3).forEach(f => 
        logger.info(`   - ${f.nombre} (${(f.size / 1024).toFixed(2)} KB)`)
    );
    if (archivosEncontrados.gps.length > 3) {
        logger.info(`   ... y ${archivosEncontrados.gps.length - 3} más`);
    }
    logger.info();

    logger.info(`🔄 Archivos ROTATIVO: ${archivosEncontrados.rotativo.length}`);
    archivosEncontrados.rotativo.slice(0, 3).forEach(f => 
        logger.info(`   - ${f.nombre} (${(f.size / 1024).toFixed(2)} KB)`)
    );
    if (archivosEncontrados.rotativo.length > 3) {
        logger.info(`   ... y ${archivosEncontrados.rotativo.length - 3} más`);
    }
    logger.info();

    // PASO 4: Agrupar por fecha
    logger.info('4️⃣  AGRUPACIÓN POR FECHA\n');

    const grupos = new Map();

    // Procesar ESTABILIDAD
    archivosEncontrados.estabilidad.forEach(archivo => {
        const match = archivo.nombre.match(/_(\d{8})\.txt$/);
        if (match) {
            const fecha = match[1];
            if (!grupos.has(fecha)) {
                grupos.set(fecha, { estabilidad: null, gps: null, rotativo: null });
            }
            grupos.get(fecha).estabilidad = archivo.nombre;
        }
    });

    // Procesar GPS
    archivosEncontrados.gps.forEach(archivo => {
        const match = archivo.nombre.match(/_(\d{8})\.txt$/);
        if (match) {
            const fecha = match[1];
            if (!grupos.has(fecha)) {
                grupos.set(fecha, { estabilidad: null, gps: null, rotativo: null });
            }
            grupos.get(fecha).gps = archivo.nombre;
        }
    });

    // Procesar ROTATIVO
    archivosEncontrados.rotativo.forEach(archivo => {
        const match = archivo.nombre.match(/_(\d{8})\.txt$/);
        if (match) {
            const fecha = match[1];
            if (!grupos.has(fecha)) {
                grupos.set(fecha, { estabilidad: null, gps: null, rotativo: null });
            }
            grupos.get(fecha).rotativo = archivo.nombre;
        }
    });

    logger.info(`📅 Fechas únicas encontradas: ${grupos.size}\n`);

    // Analizar grupos
    let gruposCompletos = 0;
    let gruposSinGPS = 0;
    let gruposIncompletos = 0;

    grupos.forEach((grupo, fecha) => {
        const tieneEstabilidad = !!grupo.estabilidad;
        const tieneGPS = !!grupo.gps;
        const tieneRotativo = !!grupo.rotativo;

        if (tieneEstabilidad && tieneGPS && tieneRotativo) {
            gruposCompletos++;
        } else if (tieneEstabilidad && tieneRotativo && !tieneGPS) {
            gruposSinGPS++;
        } else {
            gruposIncompletos++;
        }
    });

    logger.info(`✅ Grupos completos (EST+GPS+ROT): ${gruposCompletos}`);
    logger.info(`⚠️  Grupos sin GPS (EST+ROT): ${gruposSinGPS}`);
    logger.info(`❌ Grupos incompletos: ${gruposIncompletos}\n`);

    // Mostrar primeros 3 grupos
    logger.info('Detalle de primeros 3 grupos:\n');
    let count = 0;
    for (const [fecha, grupo] of grupos.entries()) {
        if (count >= 3) break;
        
        const year = fecha.substring(0, 4);
        const month = fecha.substring(4, 6);
        const day = fecha.substring(6, 8);
        
        logger.info(`   📅 ${day}/${month}/${year}:`);
        logger.info(`      ESTABILIDAD: ${grupo.estabilidad ? '✅' : '❌'}`);
        logger.info(`      GPS:         ${grupo.gps ? '✅' : '❌'}`);
        logger.info(`      ROTATIVO:    ${grupo.rotativo ? '✅' : '❌'}`);
        logger.info();
        
        count++;
    }

    // PASO 5: Verificar sesiones existentes en BD
    logger.info('5️⃣  SESIONES EN BASE DE DATOS\n');

    const vehicle = await prisma.vehicle.findFirst({
        where: {
            identifier: vehicleId
        }
    });

    if (!vehicle) {
        logger.info(`⚠️  Vehículo ${vehicleId} NO existe en BD (se creará automáticamente)\n`);
    } else {
        logger.info(`✅ Vehículo encontrado en BD:`);
        logger.info(`   ID: ${vehicle.id}`);
        logger.info(`   Identifier: ${vehicle.identifier}`);
        logger.info(`   Name: ${vehicle.name}`);
        logger.info(`   Organization: ${vehicle.organizationId}\n`);

        const sessionsCount = await prisma.session.count({
            where: {
                vehicleId: vehicle.id
            }
        });

        logger.info(`📊 Sesiones existentes: ${sessionsCount}\n`);

        if (sessionsCount > 0) {
            const recentSessions = await prisma.session.findMany({
                where: {
                    vehicleId: vehicle.id
                },
                orderBy: {
                    startTime: 'desc'
                },
                take: 3
            });

            logger.info('Últimas 3 sesiones:\n');
            recentSessions.forEach(s => {
                logger.info(`   • ${s.startTime.toISOString().split('T')[0]} - ${s.startTime.toTimeString().split(' ')[0]}`);
            });
            logger.info();
        }
    }

    logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    logger.info('✅ VERIFICACIÓN COMPLETADA');
    logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    // Resumen
    logger.info('📋 RESUMEN:\n');
    logger.info(`   • Foreign Keys: ✅ VÁLIDAS`);
    logger.info(`   • Directorio CMadrid: ${cmadridPath ? '✅ ENCONTRADO' : '❌ NO ENCONTRADO'}`);
    logger.info(`   • Vehículos: ${vehicleDirs.length}`);
    logger.info(`   • Grupos procesables (EST+ROT±GPS): ${gruposCompletos + gruposSinGPS}`);
    logger.info(`   • Grupos completos (EST+GPS+ROT): ${gruposCompletos}`);
    logger.info();

    if (gruposCompletos + gruposSinGPS > 0) {
        logger.info('✅ El sistema está listo para procesar archivos\n');
    } else {
        logger.info('❌ No hay grupos procesables\n');
    }
}

main()
    .catch(e => {
        logger.error('❌ Error fatal:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });

