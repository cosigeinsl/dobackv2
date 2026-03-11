const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const fs = require('fs');
const path = require('path');

logger.info('🚀 INICIANDO SISTEMA ÓPTIMO DE PROCESAMIENTO MASIVO');
logger.info('==================================================');

const prisma = new PrismaClient();

async function ejecutarSistema() {
    try {
        // PASO 1: Verificar conexión a base de datos
        logger.info('\n1️⃣ VERIFICANDO CONEXIÓN A BASE DE DATOS...');
        await prisma.$connect();
        logger.info('✅ Conexión exitosa a PostgreSQL');
        
        // PASO 2: Verificar organización CMadrid
        logger.info('\n2️⃣ VERIFICANDO ORGANIZACIÓN CMADRID...');
        let organization = await prisma.organization.findFirst({
            where: { name: 'CMadrid' }
        });
        
        if (!organization) {
            logger.info('📝 Creando organización CMadrid...');
            organization = await prisma.organization.create({
                data: {
                    name: 'CMadrid',
                    apiKey: 'cmadrid-api-key-2025'
                }
            });
            logger.info(`✅ Organización creada con ID: ${organization.id}`);
        } else {
            logger.info(`✅ Organización encontrada: ${organization.name} (ID: ${organization.id})`);
        }
        
        // PASO 3: Verificar usuario admin
        logger.info('\n3️⃣ VERIFICANDO USUARIO ADMIN...');
        let adminUser = await prisma.user.findFirst({
            where: { email: 'admin@cmadrid.com' }
        });
        
        if (!adminUser) {
            logger.info('📝 Creando usuario admin...');
            adminUser = await prisma.user.create({
                data: {
                    email: 'admin@cmadrid.com',
                    name: 'Administrador CMadrid',
                    password: 'admin123',
                    organizationId: organization.id,
                    role: 'ADMIN'
                }
            });
            logger.info(`✅ Usuario admin creado: ${adminUser.id}`);
        } else {
            logger.info(`✅ Usuario admin encontrado: ${adminUser.id}`);
        }
        
        // PASO 4: Verificar directorio de datos
        logger.info('\n4️⃣ VERIFICANDO DIRECTORIO DE DATOS...');
        const dataPath = path.join(__dirname, 'data/datosDoback/CMadrid');
        logger.info(`📁 Ruta de datos: ${dataPath}`);
        
        if (!fs.existsSync(dataPath)) {
            logger.info('❌ ERROR: Directorio de datos no encontrado');
            logger.info('   Verifica que existe: backend/data/datosDoback/CMadrid');
            return;
        }
        
        logger.info('✅ Directorio de datos encontrado');
        
        // PASO 5: Escanear vehículos
        logger.info('\n5️⃣ ESCANEANDO VEHÍCULOS...');
        const vehicleDirs = fs.readdirSync(dataPath, { withFileTypes: true })
            .filter(dirent => dirent.isDirectory())
            .map(dirent => dirent.name);
        
        logger.info(`📁 Vehículos encontrados: ${vehicleDirs.join(', ')}`);
        logger.info(`📊 Total de vehículos: ${vehicleDirs.length}`);
        
        if (vehicleDirs.length === 0) {
            logger.info('❌ ERROR: No se encontraron vehículos');
            return;
        }
        
        // PASO 6: Verificar/crear vehículos en BD
        logger.info('\n6️⃣ VERIFICANDO VEHÍCULOS EN BASE DE DATOS...');
        const vehiclesCreated = [];
        const vehiclesExisting = [];
        
        for (const vehicleDir of vehicleDirs) {
            const vehicleId = vehicleDir;
            
            let vehicle = await prisma.vehicle.findFirst({
                where: { identifier: vehicleId }
            });
            
            if (!vehicle) {
                logger.info(`📝 Creando vehículo: ${vehicleId}`);
                vehicle = await prisma.vehicle.create({
                    data: {
                        name: vehicleId,
                        licensePlate: vehicleId,
                        model: 'DOBACK',
                        identifier: vehicleId,
                        type: 'VAN',
                        organizationId: organization.id,
                        status: 'ACTIVE'
                    }
                });
                vehiclesCreated.push(vehicleId);
                logger.info(`✅ Vehículo creado: ${vehicle.id}`);
            } else {
                vehiclesExisting.push(vehicleId);
                logger.info(`✅ Vehículo existente: ${vehicle.id}`);
            }
        }
        
        logger.info(`📊 Resumen vehículos:`);
        logger.info(`   - Creados: ${vehiclesCreated.length}`);
        logger.info(`   - Existentes: ${vehiclesExisting.length}`);
        
        // PASO 7: Analizar sesiones de datos
        logger.info('\n7️⃣ ANALIZANDO SESIONES DE DATOS...');
        const sessions = new Map();
        let totalFiles = 0;
        
        // Crear mapeo de identificadores a IDs de vehículos
        const vehicleMapping = new Map();
        for (const vehicleDir of vehicleDirs) {
            const vehicle = await prisma.vehicle.findFirst({
                where: { identifier: vehicleDir }
            });
            if (vehicle) {
                vehicleMapping.set(vehicleDir, vehicle.id);
            }
        }
        
        for (const vehicleDir of vehicleDirs) {
            const vehiclePath = path.join(dataPath, vehicleDir);
            logger.info(`\n🔍 Analizando vehículo: ${vehicleDir}`);
            
            for (const dataType of ['GPS', 'CAN', 'estabilidad', 'rotativo']) {
                const typePath = path.join(vehiclePath, dataType);
                if (fs.existsSync(typePath)) {
                    const files = fs.readdirSync(typePath)
                        .filter(file => file.endsWith('.txt'));
                    
                    totalFiles += files.length;
                    logger.info(`   📁 ${dataType}: ${files.length} archivos`);
                    
                    for (const file of files) {
                        const match = file.match(/^([A-Z_]+)_DOBACK(\d+)_(\d{8})_(\d+)\.txt$/);
                        if (match) {
                            const [, fileType, vehicleId, date, sequence] = match;
                            const sessionKey = `${vehicleId}_${date}_${sequence}`;
                            
                            if (!sessions.has(sessionKey)) {
                                sessions.set(sessionKey, {
                                    vehicleId: vehicleMapping.get(vehicleDir), // Usar ID real del vehículo
                                    date,
                                    sequence: parseInt(sequence),
                                    files: { GPS: [], CAN: [], ESTABILIDAD: [], ROTATIVO: [] }
                                });
                            }
                            
                            sessions.get(sessionKey).files[fileType] = file;
                        }
                    }
                }
            }
        }
        
        logger.info(`\n📊 RESUMEN DE DATOS:`);
        logger.info(`   - Total archivos: ${totalFiles}`);
        logger.info(`   - Sesiones detectadas: ${sessions.size}`);
        
        if (sessions.size === 0) {
            logger.info('❌ ERROR: No se detectaron sesiones válidas');
            return;
        }
        
        // PASO 8: Procesar primeras 5 sesiones como prueba
        logger.info('\n8️⃣ PROCESANDO PRIMERAS 5 SESIONES...');
        let processed = 0;
        let skipped = 0;
        
        for (const [key, session] of sessions) {
            if (processed >= 5) break;
            
            logger.info(`\n🔍 Procesando sesión: ${key}`);
            
            // Convertir fecha de YYYYMMDD a DateTime
            const sessionDate = new Date(session.date.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3'));
            
            // Verificar si la sesión ya existe
            const existingSession = await prisma.session.findFirst({
                where: {
                    vehicleId: session.vehicleId,
                    startTime: sessionDate,
                    sequence: session.sequence
                }
            });
            
            if (existingSession) {
                logger.info(`   ⏭️ Sesión ya existe: ${existingSession.id}`);
                skipped++;
                continue;
            }
            
            // Crear sesión con todos los campos requeridos
            const newSession = await prisma.session.create({
                data: {
                    vehicleId: session.vehicleId,
                    userId: adminUser.id,
                    organizationId: organization.id,
                    startTime: sessionDate,
                    endTime: sessionDate, // Por ahora igual que startTime
                    sequence: session.sequence,
                    sessionNumber: session.sequence,
                    status: 'COMPLETED',
                    type: 'ROUTINE',
                    source: 'AUTOMATIC_UPLOAD'
                }
            });
            
            logger.info(`   ✅ Sesión creada: ${newSession.id}`);
            processed++;
        }
        
        // PASO 9: Resumen final
        logger.info('\n==================================================');
        logger.info('✅ SISTEMA ÓPTIMO EJECUTADO CORRECTAMENTE');
        logger.info('==================================================');
        logger.info(`📊 RESUMEN FINAL:`);
        logger.info(`   - Organización: ${organization.name}`);
        logger.info(`   - Usuario admin: ${adminUser.name}`);
        logger.info(`   - Vehículos totales: ${vehicleDirs.length}`);
        logger.info(`   - Vehículos creados: ${vehiclesCreated.length}`);
        logger.info(`   - Vehículos existentes: ${vehiclesExisting.length}`);
        logger.info(`   - Archivos escaneados: ${totalFiles}`);
        logger.info(`   - Sesiones detectadas: ${sessions.size}`);
        logger.info(`   - Sesiones procesadas: ${processed}`);
        logger.info(`   - Sesiones omitidas: ${skipped}`);
        logger.info('\n🎯 El sistema está listo para procesamiento masivo');
        logger.info('💡 Para procesar todas las sesiones, ejecuta: node procesar-todas-sesiones.js');
        
    } catch (error) {
        logger.error('\n❌ ERROR CRÍTICO:');
        logger.error(error);
        logger.error('\n🔧 Posibles soluciones:');
        logger.error('   1. Verifica que PostgreSQL esté ejecutándose');
        logger.error('   2. Verifica la variable DATABASE_URL en .env');
        logger.error('   3. Ejecuta: npx prisma generate');
        logger.error('   4. Ejecuta: npx prisma db push');
    } finally {
        await prisma.$disconnect();
        logger.info('\n🔌 Conexión a base de datos cerrada');
    }
}

// Ejecutar el sistema
ejecutarSistema(); 