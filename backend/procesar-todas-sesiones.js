const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const fs = require('fs');
const path = require('path');

logger.info('🚀 PROCESANDO TODAS LAS SESIONES MASIVAMENTE');
logger.info('============================================');

const prisma = new PrismaClient();

async function procesarTodasSesiones() {
    try {
        // PASO 1: Verificar conexión a base de datos
        logger.info('\n1️⃣ VERIFICANDO CONEXIÓN A BASE DE DATOS...');
        await prisma.$connect();
        logger.info('✅ Conexión exitosa a PostgreSQL');
        
        // PASO 2: Obtener organización y usuario admin
        logger.info('\n2️⃣ OBTENIENDO DATOS DE CONFIGURACIÓN...');
        const organization = await prisma.organization.findFirst({
            where: { name: 'CMadrid' }
        });
        
        const adminUser = await prisma.user.findFirst({
            where: { email: 'admin@cmadrid.com' }
        });
        
        if (!organization || !adminUser) {
            logger.info('❌ ERROR: Organización o usuario admin no encontrados');
            logger.info('   Ejecuta primero: node ejecutar-sistema-completo.js');
            return;
        }
        
        logger.info(`✅ Organización: ${organization.name}`);
        logger.info(`✅ Usuario admin: ${adminUser.name}`);
        
        // PASO 3: Escanear directorio de datos
        logger.info('\n3️⃣ ESCANEANDO DIRECTORIO DE DATOS...');
        const dataPath = path.join(__dirname, 'data/datosDoback/CMadrid');
        
        if (!fs.existsSync(dataPath)) {
            logger.info('❌ ERROR: Directorio de datos no encontrado');
            return;
        }
        
        const vehicleDirs = fs.readdirSync(dataPath, { withFileTypes: true })
            .filter(dirent => dirent.isDirectory())
            .map(dirent => dirent.name);
        
        logger.info(`✅ Vehículos encontrados: ${vehicleDirs.length}`);
        
        // PASO 4: Crear mapeo de vehículos
        logger.info('\n4️⃣ CREANDO MAPEO DE VEHÍCULOS...');
        const vehicleMapping = new Map();
        for (const vehicleDir of vehicleDirs) {
            const vehicle = await prisma.vehicle.findFirst({
                where: { identifier: vehicleDir }
            });
            if (vehicle) {
                vehicleMapping.set(vehicleDir, vehicle.id);
            }
        }
        
        logger.info(`✅ Mapeo creado para ${vehicleMapping.size} vehículos`);
        
        // PASO 5: Analizar todas las sesiones
        logger.info('\n5️⃣ ANALIZANDO TODAS LAS SESIONES...');
        const sessions = new Map();
        let totalFiles = 0;
        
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
                                    vehicleId: vehicleMapping.get(vehicleDir),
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
        
        // PASO 6: Procesar todas las sesiones
        logger.info('\n6️⃣ PROCESANDO TODAS LAS SESIONES...');
        let processed = 0;
        let skipped = 0;
        let errors = 0;
        const batchSize = 100; // Procesar en lotes de 100
        
        const sessionEntries = Array.from(sessions.entries());
        const totalSessions = sessionEntries.length;
        
        logger.info(`📊 Procesando ${totalSessions} sesiones en lotes de ${batchSize}...`);
        
        for (let i = 0; i < sessionEntries.length; i += batchSize) {
            const batch = sessionEntries.slice(i, i + batchSize);
            logger.info(`\n📦 Procesando lote ${Math.floor(i / batchSize) + 1}/${Math.ceil(totalSessions / batchSize)}`);
            
            for (const [key, session] of batch) {
                try {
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
                        skipped++;
                        continue;
                    }
                    
                    // Crear sesión
                    await prisma.session.create({
                        data: {
                            vehicleId: session.vehicleId,
                            userId: adminUser.id,
                            organizationId: organization.id,
                            startTime: sessionDate,
                            endTime: sessionDate,
                            sequence: session.sequence,
                            sessionNumber: session.sequence,
                            status: 'COMPLETED',
                            type: 'ROUTINE',
                            source: 'AUTOMATIC_UPLOAD'
                        }
                    });
                    
                    processed++;
                    
                    // Mostrar progreso cada 50 sesiones
                    if (processed % 50 === 0) {
                        logger.info(`   ✅ Procesadas: ${processed}, Omitidas: ${skipped}, Errores: ${errors}`);
                    }
                    
                } catch (error) {
                    logger.info(`   ❌ Error procesando sesión ${key}: ${error.message}`);
                    errors++;
                }
            }
            
            // Pausa entre lotes para evitar sobrecarga
            if (i + batchSize < sessionEntries.length) {
                logger.info('   ⏸️ Pausa entre lotes...');
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
        }
        
        // PASO 7: Resumen final
        logger.info('\n============================================');
        logger.info('✅ PROCESAMIENTO MASIVO COMPLETADO');
        logger.info('============================================');
        logger.info(`📊 RESUMEN FINAL:`);
        logger.info(`   - Organización: ${organization.name}`);
        logger.info(`   - Vehículos: ${vehicleDirs.length}`);
        logger.info(`   - Archivos escaneados: ${totalFiles}`);
        logger.info(`   - Sesiones detectadas: ${totalSessions}`);
        logger.info(`   - Sesiones procesadas: ${processed}`);
        logger.info(`   - Sesiones omitidas: ${skipped}`);
        logger.info(`   - Errores: ${errors}`);
        logger.info(`   - Tasa de éxito: ${((processed / totalSessions) * 100).toFixed(2)}%`);
        
        if (errors > 0) {
            logger.info('\n⚠️ Algunas sesiones tuvieron errores. Revisa los logs anteriores.');
        } else {
            logger.info('\n🎉 ¡Todas las sesiones procesadas exitosamente!');
        }
        
        logger.info('\n🎯 Sistema de procesamiento masivo completado');
        logger.info('💡 Ahora puedes usar el dashboard para ver los datos procesados');
        
    } catch (error) {
        logger.error('\n❌ ERROR CRÍTICO:');
        logger.error(error);
    } finally {
        await prisma.$disconnect();
        logger.info('\n🔌 Conexión a base de datos cerrada');
    }
}

// Ejecutar el procesamiento masivo
procesarTodasSesiones(); 