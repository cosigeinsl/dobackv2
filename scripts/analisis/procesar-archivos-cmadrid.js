/**
 * 🚀 PROCESAR ARCHIVOS CMADRID VIA HTTP
 * 
 * Llama al endpoint /api/upload/process-all-cmadrid
 * (lo mismo que hace el frontend)
 */

const http = require('http');
const { logger } = require('../utils/logger');

async function procesarCMadrid() {
    logger.info('🚀 PROCESAMIENTO AUTOMÁTICO DE CMADRID\n');
    logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    logger.info('⏳ Iniciando procesamiento (esto puede tardar varios minutos)...\n');

    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'localhost',
            port: 9998,
            path: '/api/upload/process-all-cmadrid',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': 0
            },
            timeout: 600000 // 10 minutos
        };

        const req = http.request(options, (res) => {
            let data = '';

            res.on('data', (chunk) => {
                data += chunk;
            });

            res.on('end', () => {
                logger.info('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
                logger.info('✅ PROCESAMIENTO COMPLETADO');
                logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

                try {
                    const result = JSON.parse(data);
                    
                    if (result.success) {
                        logger.info('📊 RESUMEN:\n');
                        logger.info(`   • Total archivos procesados: ${result.totalArchivosLeidos || 0}`);
                        logger.info(`   • Total sesiones creadas: ${result.totalSesionesCreadas || 0}`);
                        logger.info(`   • Vehículos procesados: ${result.results?.length || 0}\n`);

                        if (result.results && result.results.length > 0) {
                            logger.info('📋 Detalle por vehículo:\n');
                            result.results.forEach(vehicleResult => {
                                logger.info(`   🚗 ${vehicleResult.vehicleId}:`);
                                logger.info(`      • Archivos procesados: ${vehicleResult.filesProcessed || 0}`);
                                logger.info(`      • Sesiones creadas: ${vehicleResult.savedSessions || 0}`);
                                
                                if (vehicleResult.sessionDetails && vehicleResult.sessionDetails.length > 0) {
                                    const creadas = vehicleResult.sessionDetails.filter(s => s.status === 'CREADA');
                                    const omitidas = vehicleResult.sessionDetails.filter(s => s.status === 'OMITIDA');
                                    
                                    if (creadas.length > 0) {
                                        logger.info(`\n      ✅ Sesiones creadas (${creadas.length}):`);
                                        creadas.forEach(s => {
                                            logger.info(`         • Sesión ${s.sessionNumber}: ${s.startTime} - ${s.endTime} (${s.durationFormatted})`);
                                            if (s.estabilidad) logger.info(`           ESTABILIDAD: ${s.estabilidad.fileName}`);
                                            if (s.gps) logger.info(`           GPS: ${s.gps.fileName}`);
                                            if (s.rotativo) logger.info(`           ROTATIVO: ${s.rotativo.fileName}`);
                                        });
                                    }
                                    
                                    if (omitidas.length > 0) {
                                        logger.info(`\n      ⚠️  Sesiones omitidas (${omitidas.length}):`);
                                        omitidas.slice(0, 3).forEach(s => {
                                            logger.info(`         • Sesión ${s.sessionNumber}: ${s.reason}`);
                                        });
                                        if (omitidas.length > 3) {
                                            logger.info(`         ... y ${omitidas.length - 3} más`);
                                        }
                                    }
                                }
                                logger.info();
                            });
                        }
                        
                        resolve(result);
                    } else {
                        logger.info('❌ Error en procesamiento:', result.error);
                        reject(new Error(result.error));
                    }
                } catch (error) {
                    logger.info('❌ Error parseando respuesta:', error.message);
                    logger.info('\nRespuesta recibida:', data.substring(0, 500));
                    reject(error);
                }
            });
        });

        req.on('error', (error) => {
            logger.info('\n❌ ERROR DE CONEXIÓN:', error.message);
            logger.info('\n⚠️  Verifica que el backend esté corriendo en puerto 9998');
            reject(error);
        });

        req.on('timeout', () => {
            logger.info('\n⏱️  TIMEOUT: El procesamiento está tomando más de 10 minutos');
            logger.info('    Esto es normal para archivos grandes');
            logger.info('    El procesamiento continúa en segundo plano\n');
            req.destroy();
            resolve({ timeout: true });
        });

        req.end();
    });
}

procesarCMadrid()
    .then(() => {
        logger.info('🎉 Script finalizado\n');
        process.exit(0);
    })
    .catch((error) => {
        logger.error('\n💥 Error fatal:', error.message);
        process.exit(1);
    });
