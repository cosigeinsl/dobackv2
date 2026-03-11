const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { logger } = require('./scripts/utils/logger');

const prisma = new PrismaClient();

async function main() {
    logger.info('🚀 Iniciando sistema óptimo de procesamiento...');
    
    try {
        // 1. Verificar conexión a base de datos
        logger.info('\n1️⃣ Verificando conexión a base de datos...');
        await prisma.$connect();
        logger.info('✅ Conexión exitosa');
        
        // 2. Verificar organización CMadrid
        logger.info('\n2️⃣ Verificando organización CMadrid...');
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
            logger.info('✅ Organización creada:', organization.id);
        } else {
            logger.info('✅ Organización encontrada:', organization.id);
        }
        
        // 3. Verificar directorio de datos
        logger.info('\n3️⃣ Verificando directorio de datos...');
        const dataPath = path.join(__dirname, 'data/datosDoback/CMadrid');
        
        if (!fs.existsSync(dataPath)) {
            logger.info('❌ Directorio de datos no encontrado:', dataPath);
            return;
        }
        
        logger.info('✅ Directorio encontrado');
        
        // 4. Escanear vehículos
        logger.info('\n4️⃣ Escaneando vehículos...');
        const vehicleDirs = fs.readdirSync(dataPath, { withFileTypes: true })
            .filter(dirent => dirent.isDirectory())
            .map(dirent => dirent.name);
        
        logger.info('📁 Vehículos encontrados:', vehicleDirs);
        
        // 5. Verificar/crear vehículos en BD
        logger.info('\n5️⃣ Verificando vehículos en base de datos...');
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
                logger.info(`✅ Vehículo creado: ${vehicle.id}`);
            } else {
                logger.info(`✅ Vehículo existente: ${vehicle.id}`);
            }
        }
        
        // 6. Analizar sesiones
        logger.info('\n6️⃣ Analizando sesiones de datos...');
        const sessions = new Map();
        
        for (const vehicleDir of vehicleDirs) {
            const vehiclePath = path.join(dataPath, vehicleDir);
            
            for (const dataType of ['GPS', 'CAN', 'estabilidad', 'rotativo']) {
                const typePath = path.join(vehiclePath, dataType);
                if (fs.existsSync(typePath)) {
                    const files = fs.readdirSync(typePath)
                        .filter(file => file.endsWith('.txt'));
                    
                    for (const file of files) {
                        const match = file.match(/^([A-Z_]+)_DOBACK(\d+)_(\d{8})_(\d+)\.txt$/);
                        if (match) {
                            const [, fileType, vehicleId, date, sequence] = match;
                            const sessionKey = `${vehicleId}_${date}_${sequence}`;
                            
                            if (!sessions.has(sessionKey)) {
                                sessions.set(sessionKey, {
                                    vehicleId: `DOBACK${vehicleId}`,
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
        
        logger.info(`📊 Total de sesiones detectadas: ${sessions.size}`);
        
        // 7. Procesar primeras 3 sesiones como prueba
        logger.info('\n7️⃣ Procesando primeras 3 sesiones...');
        let processed = 0;
        
        for (const [key, session] of sessions) {
            if (processed >= 3) break;
            
            logger.info(`\n🔍 Procesando sesión: ${key}`);
            
            // Verificar si la sesión ya existe
            const existingSession = await prisma.session.findFirst({
                where: {
                    vehicleId: session.vehicleId,
                    date: new Date(session.date.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')),
                    sequence: session.sequence
                }
            });
            
            if (existingSession) {
                logger.info(`  ⏭️ Sesión ya existe: ${existingSession.id}`);
                processed++;
                continue;
            }
            
            // Crear sesión
            const newSession = await prisma.session.create({
                data: {
                    vehicleId: session.vehicleId,
                    date: new Date(session.date.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')),
                    sequence: session.sequence,
                    status: 'PROCESSED'
                }
            });
            
            logger.info(`  ✅ Sesión creada: ${newSession.id}`);
            processed++;
        }
        
        logger.info('\n✅ Sistema óptimo ejecutado correctamente');
        logger.info(`📊 Resumen:`);
        logger.info(`  - Organización: ${organization.name}`);
        logger.info(`  - Vehículos: ${vehicleDirs.length}`);
        logger.info(`  - Sesiones detectadas: ${sessions.size}`);
        logger.info(`  - Sesiones procesadas: ${processed}`);
        
    } catch (error) {
        logger.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

main(); 