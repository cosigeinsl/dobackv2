const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

logger.info('🚀 PROCESANDO SESIONES CORRECTAMENTE');
logger.info('====================================');

const prisma = new PrismaClient();

// Función para leer cabecera de archivo y extraer fecha
function leerCabeceraArchivo(filePath) {
    try {
        const content = fs.readFileSync(filePath, 'utf8');
        const lines = content.split('\n');
        
        // Buscar línea que contenga fecha (formato: Tipo;fecha;vehículo;sesión)
        for (const line of lines) {
            if (line.includes(';') && line.match(/\d{8}/)) {
                const parts = line.split(';');
                if (parts.length >= 2) {
                    const fechaPart = parts[1];
                    const fechaMatch = fechaPart.match(/(\d{4})(\d{2})(\d{2})/);
                    if (fechaMatch) {
                        return {
                            fecha: fechaMatch[0],
                            tipo: parts[0],
                            vehiculo: parts[2] || '',
                            sesion: parts[3] || ''
                        };
                    }
                }
            }
        }
        return null;
    } catch (error) {
        logger.info(`   ❌ Error leyendo cabecera de ${filePath}: ${error.message}`);
        return null;
    }
}

// Función para decodificar archivo CAN
async function decodificarArchivoCAN(filePath) {
    return new Promise((resolve, reject) => {
        const pythonScript = path.join(__dirname, 'data/DECODIFICADOR CAN/decodificador_can_unificado.py');
        
        if (!fs.existsSync(pythonScript)) {
            logger.info(`   ⚠️ Decodificador CAN no encontrado: ${pythonScript}`);
            resolve(false);
            return;
        }
        
        const pythonProcess = spawn('python', [pythonScript, filePath]);
        
        let output = '';
        let errorOutput = '';
        
        pythonProcess.stdout.on('data', (data) => {
            output += data.toString();
        });
        
        pythonProcess.stderr.on('data', (data) => {
            errorOutput += data.toString();
        });
        
        pythonProcess.on('close', (code) => {
            if (code === 0) {
                logger.info(`   ✅ CAN decodificado: ${path.basename(filePath)}`);
                resolve(true);
            } else {
                logger.info(`   ❌ Error decodificando CAN: ${errorOutput}`);
                resolve(false);
            }
        });
    });
}

// Función para obtener tamaño de archivo en MB
function obtenerTamanoArchivoMB(filePath) {
    try {
        const stats = fs.statSync(filePath);
        return stats.size / (1024 * 1024); // Convertir a MB
    } catch (error) {
        return 0;
    }
}

async function procesarSesionesCorrecto() {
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
        
        // PASO 5: Analizar archivos de estabilidad > 1MB
        logger.info('\n5️⃣ ANALIZANDO ARCHIVOS DE ESTABILIDAD > 1MB...');
        const sesionesReales = new Map();
        
        for (const vehicleDir of vehicleDirs) {
            const vehiclePath = path.join(dataPath, vehicleDir);
            logger.info(`\n🔍 Analizando vehículo: ${vehicleDir}`);
            
            // Buscar archivos de estabilidad > 1MB
            const estabilidadPath = path.join(vehiclePath, 'estabilidad');
            if (!fs.existsSync(estabilidadPath)) {
                logger.info(`   ⚠️ No hay carpeta estabilidad para ${vehicleDir}`);
                continue;
            }
            
            const archivosEstabilidad = fs.readdirSync(estabilidadPath)
                .filter(file => file.endsWith('.txt'))
                .map(file => ({
                    nombre: file,
                    ruta: path.join(estabilidadPath, file),
                    tamano: obtenerTamanoArchivoMB(path.join(estabilidadPath, file))
                }))
                .filter(archivo => archivo.tamano > 1); // Solo > 1MB
            
            logger.info(`   📁 Estabilidad > 1MB: ${archivosEstabilidad.length} archivos`);
            
            // Para cada archivo de estabilidad > 1MB, buscar coincidencias
            for (const archivoEstabilidad of archivosEstabilidad) {
                logger.info(`   🔍 Analizando: ${archivoEstabilidad.nombre} (${archivoEstabilidad.tamano.toFixed(2)}MB)`);
                
                // Leer cabecera del archivo de estabilidad
                const cabeceraEstabilidad = leerCabeceraArchivo(archivoEstabilidad.ruta);
                if (!cabeceraEstabilidad) {
                    logger.info(`   ❌ No se pudo leer cabecera de estabilidad`);
                    continue;
                }
                
                logger.info(`   📅 Fecha estabilidad: ${cabeceraEstabilidad.fecha}`);
                
                // Buscar archivos coincidentes en GPS, CAN y rotativo
                const archivosCoincidentes = {
                    estabilidad: archivoEstabilidad,
                    gps: null,
                    can: null,
                    rotativo: null
                };
                
                // Buscar GPS coincidente
                const gpsPath = path.join(vehiclePath, 'GPS');
                if (fs.existsSync(gpsPath)) {
                    const archivosGPS = fs.readdirSync(gpsPath)
                        .filter(file => file.endsWith('.txt'));
                    
                    for (const archivoGPS of archivosGPS) {
                        const cabeceraGPS = leerCabeceraArchivo(path.join(gpsPath, archivoGPS));
                        if (cabeceraGPS && cabeceraGPS.fecha === cabeceraEstabilidad.fecha) {
                            archivosCoincidentes.gps = {
                                nombre: archivoGPS,
                                ruta: path.join(gpsPath, archivoGPS),
                                cabecera: cabeceraGPS
                            };
                            logger.info(`   ✅ GPS coincidente: ${archivoGPS}`);
                            break;
                        }
                    }
                }
                
                // Buscar CAN coincidente y decodificar
                const canPath = path.join(vehiclePath, 'CAN');
                if (fs.existsSync(canPath)) {
                    const archivosCAN = fs.readdirSync(canPath)
                        .filter(file => file.endsWith('.txt'));
                    
                    for (const archivoCAN of archivosCAN) {
                        const cabeceraCAN = leerCabeceraArchivo(path.join(canPath, archivoCAN));
                        if (cabeceraCAN && cabeceraCAN.fecha === cabeceraEstabilidad.fecha) {
                            logger.info(`   🔧 Decodificando CAN: ${archivoCAN}`);
                            const decodificado = await decodificarArchivoCAN(path.join(canPath, archivoCAN));
                            
                            archivosCoincidentes.can = {
                                nombre: archivoCAN,
                                ruta: path.join(canPath, archivoCAN),
                                cabecera: cabeceraCAN,
                                decodificado: decodificado
                            };
                            break;
                        }
                    }
                }
                
                // Buscar rotativo coincidente
                const rotativoPath = path.join(vehiclePath, 'rotativo');
                if (fs.existsSync(rotativoPath)) {
                    const archivosRotativo = fs.readdirSync(rotativoPath)
                        .filter(file => file.endsWith('.txt'));
                    
                    for (const archivoRotativo of archivosRotativo) {
                        const cabeceraRotativo = leerCabeceraArchivo(path.join(rotativoPath, archivoRotativo));
                        if (cabeceraRotativo && cabeceraRotativo.fecha === cabeceraEstabilidad.fecha) {
                            archivosCoincidentes.rotativo = {
                                nombre: archivoRotativo,
                                ruta: path.join(rotativoPath, archivoRotativo),
                                cabecera: cabeceraRotativo
                            };
                            logger.info(`   ✅ Rotativo coincidente: ${archivoRotativo}`);
                            break;
                        }
                    }
                }
                
                // Crear sesión solo si hay al menos estabilidad + otro archivo
                const archivosValidos = Object.values(archivosCoincidentes).filter(a => a !== null).length;
                if (archivosValidos >= 2) {
                    const sessionKey = `${vehicleDir}_${cabeceraEstabilidad.fecha}_${cabeceraEstabilidad.sesion}`;
                    
                    sesionesReales.set(sessionKey, {
                        vehicleId: vehicleMapping.get(vehicleDir),
                        fecha: cabeceraEstabilidad.fecha,
                        sesion: cabeceraEstabilidad.sesion,
                        archivos: archivosCoincidentes,
                        archivosValidos: archivosValidos
                    });
                    
                    logger.info(`   ✅ Sesión válida creada: ${sessionKey} (${archivosValidos} archivos)`);
                } else {
                    logger.info(`   ⚠️ Sesión descartada: solo ${archivosValidos} archivos válidos`);
                }
            }
        }
        
        logger.info(`\n📊 RESUMEN DE SESIONES REALES:`);
        logger.info(`   - Sesiones válidas detectadas: ${sesionesReales.size}`);
        
        if (sesionesReales.size === 0) {
            logger.info('❌ ERROR: No se detectaron sesiones válidas');
            return;
        }
        
        // PASO 6: Procesar sesiones reales
        logger.info('\n6️⃣ PROCESANDO SESIONES REALES...');
        let processed = 0;
        let skipped = 0;
        let errors = 0;
        
        for (const [key, session] of sesionesReales) {
            try {
                logger.info(`\n🔍 Procesando sesión: ${key}`);
                logger.info(`   📁 Archivos: ${session.archivosValidos} válidos`);
                
                // Convertir fecha de YYYYMMDD a DateTime
                const sessionDate = new Date(session.fecha.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3'));
                
                // Verificar si la sesión ya existe
                const existingSession = await prisma.session.findFirst({
                    where: {
                        vehicleId: session.vehicleId,
                        startTime: sessionDate,
                        sequence: parseInt(session.sesion) || 0
                    }
                });
                
                if (existingSession) {
                    logger.info(`   ⏭️ Sesión ya existe: ${existingSession.id}`);
                    skipped++;
                    continue;
                }
                
                // Crear sesión
                const newSession = await prisma.session.create({
                    data: {
                        vehicleId: session.vehicleId,
                        userId: adminUser.id,
                        organizationId: organization.id,
                        startTime: sessionDate,
                        endTime: sessionDate,
                        sequence: parseInt(session.sesion) || 0,
                        sessionNumber: parseInt(session.sesion) || 0,
                        status: 'COMPLETED',
                        type: 'ROUTINE',
                        source: 'AUTOMATIC_UPLOAD'
                    }
                });
                
                logger.info(`   ✅ Sesión creada: ${newSession.id}`);
                processed++;
                
            } catch (error) {
                logger.info(`   ❌ Error procesando sesión ${key}: ${error.message}`);
                errors++;
            }
        }
        
        // PASO 7: Resumen final
        logger.info('\n====================================');
        logger.info('✅ PROCESAMIENTO CORRECTO COMPLETADO');
        logger.info('====================================');
        logger.info(`📊 RESUMEN FINAL:`);
        logger.info(`   - Organización: ${organization.name}`);
        logger.info(`   - Vehículos: ${vehicleDirs.length}`);
        logger.info(`   - Sesiones válidas detectadas: ${sesionesReales.size}`);
        logger.info(`   - Sesiones procesadas: ${processed}`);
        logger.info(`   - Sesiones omitidas: ${skipped}`);
        logger.info(`   - Errores: ${errors}`);
        
        if (errors > 0) {
            logger.info('\n⚠️ Algunas sesiones tuvieron errores. Revisa los logs anteriores.');
        } else {
            logger.info('\n🎉 ¡Todas las sesiones procesadas exitosamente!');
        }
        
        logger.info('\n🎯 Sistema de procesamiento correcto completado');
        logger.info('💡 Ahora puedes usar el dashboard para ver los datos procesados');
        
    } catch (error) {
        logger.error('\n❌ ERROR CRÍTICO:');
        logger.error(error);
    } finally {
        await prisma.$disconnect();
        logger.info('\n🔌 Conexión a base de datos cerrada');
    }
}

// Ejecutar el procesamiento correcto
procesarSesionesCorrecto(); 