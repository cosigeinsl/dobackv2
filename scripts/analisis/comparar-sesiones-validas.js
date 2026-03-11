/**
 * 📊 COMPARAR SESIONES VÁLIDAS (CON 3 TIPOS)
 * 
 * Compara las sesiones ✅ del análisis real (con GPS)
 * con las detectadas por el sistema
 */

const fs = require('fs');
const { PrismaClient } = require('@prisma/client');
const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

async function compararSesionesValidas() {
    logger.info('📊 COMPARACIÓN: SESIONES VÁLIDAS (CON 3 TIPOS DE ARCHIVOS)\n');
    logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    try {
        // Leer análisis real
        const analisisReal = fs.readFileSync('resumendoback/Analisis_Sesiones_CMadrid_real.md', 'utf8');

        // Extraer SOLO sesiones ✅ (con los 3 tipos)
        const sesionesValidasReal = [];
        const lineas = analisisReal.split('\n');
        
        let vehiculoActual = null;
        let fechaActual = null;
        let sesionActual = null;
        let tieneEstabilidad = false;
        let tieneGPS = false;
        let tieneRotativo = false;
        let inicioSesion = null;
        let finSesion = null;

        for (let i = 0; i < lineas.length; i++) {
            const linea = lineas[i];

            // Detectar vehículo
            if (linea.includes('## 🚒 DOBACK024')) vehiculoActual = 'doback024';
            else if (linea.includes('## 🚒 DOBACK027')) vehiculoActual = 'doback027';
            else if (linea.includes('## 🚒 DOBACK028')) vehiculoActual = 'doback028';

            // Detectar fecha
            const matchFecha = linea.match(/### 📅 (\d{2})\/(\d{2})\/(\d{4})/);
            if (matchFecha && vehiculoActual) {
                fechaActual = `${matchFecha[3]}-${matchFecha[2]}-${matchFecha[1]}`;
            }

            // Detectar inicio de sesión
            const matchSesion = linea.match(/#### Sesión (\d+)/);
            if (matchSesion && vehiculoActual && fechaActual) {
                // Resetear datos de sesión anterior
                sesionActual = parseInt(matchSesion[1]);
                tieneEstabilidad = false;
                tieneGPS = false;
                tieneRotativo = false;
                inicioSesion = null;
                finSesion = null;
            }

            // Detectar tipo de archivo
            if (linea.includes('**ESTABILIDAD:**') && linea.includes('✅')) {
                tieneEstabilidad = true;
                const matchTime = linea.match(/inicio (\d{2}):(\d{2}):(\d{2})/);
                if (matchTime && !inicioSesion) {
                    inicioSesion = `${matchTime[1]}:${matchTime[2]}:${matchTime[3]}`;
                }
            }
            if (linea.includes('**GPS:**') && linea.includes('✅')) {
                tieneGPS = true;
                const matchTime = linea.match(/inicio (\d{2}):(\d{2}):(\d{2})/);
                if (matchTime && !inicioSesion) {
                    inicioSesion = `${matchTime[1]}:${matchTime[2]}:${matchTime[3]}`;
                }
            }
            if (linea.includes('**ROTATIVO:**') && linea.includes('✅')) {
                tieneRotativo = true;
                const matchTime = linea.match(/inicio (\d{2}):(\d{2}):(\d{2})/);
                if (matchTime && !inicioSesion) {
                    inicioSesion = `${matchTime[1]}:${matchTime[2]}:${matchTime[3]}`;
                }
            }

            // Detectar resumen de sesión
            if (linea.includes('**Resumen sesión:**') && sesionActual) {
                const esValida = linea.includes('✅');
                
                if (esValida && tieneEstabilidad && tieneGPS && tieneRotativo) {
                    const matchInicio = linea.match(/inicio (\d{2}):(\d{2}):(\d{2})/);
                    const matchFin = linea.match(/fin (\d{2}):(\d{2}):(\d{2})/);
                    const matchDuracion = linea.match(/duración ([\d\s\w]+)/);
                    
                    if (matchInicio && matchFin) {
                        sesionesValidasReal.push({
                            vehiculo: vehiculoActual,
                            fecha: fechaActual,
                            sesion: sesionActual,
                            inicio: `${matchInicio[1]}:${matchInicio[2]}:${matchInicio[3]}`,
                            fin: `${matchFin[1]}:${matchFin[2]}:${matchFin[3]}`,
                            duracion: matchDuracion ? matchDuracion[1].trim() : 'N/A'
                        });
                    }
                }
            }
        }

        logger.info(`✅ Sesiones VÁLIDAS en análisis real (con 3 tipos): ${sesionesValidasReal.length}\n`);

        // Obtener sesiones del sistema
        const sessions = await prisma.session.findMany({
            include: {
                Vehicle: true
            },
            orderBy: [
                { startTime: 'asc' }
            ]
        });

        logger.info(`💾 Sesiones detectadas por el sistema: ${sessions.length}\n`);
        logger.info(`📉 Diferencia: ${sesionesValidasReal.length - sessions.length} sesiones faltantes\n`);

        // Agrupar por vehículo
        const porVehiculo = {
            doback024: { real: [], sistema: [] },
            doback027: { real: [], sistema: [] },
            doback028: { real: [], sistema: [] }
        };

        sesionesValidasReal.forEach(s => {
            if (porVehiculo[s.vehiculo]) {
                porVehiculo[s.vehiculo].real.push(s);
            }
        });

        sessions.forEach(s => {
            const vehiculo = s.Vehicle.identifier;
            if (porVehiculo[vehiculo]) {
                const fecha = s.startTime.toISOString().split('T')[0];
                const hora = s.startTime.toTimeString().split(' ')[0];
                porVehiculo[vehiculo].sistema.push({
                    fecha,
                    inicio: hora,
                    fin: s.endTime ? s.endTime.toTimeString().split(' ')[0] : 'N/A'
                });
            }
        });

        // Comparación por vehículo
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        logger.info('📊 COMPARACIÓN POR VEHÍCULO');
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

        for (const [vehiculo, datos] of Object.entries(porVehiculo)) {
            logger.info(`🚗 ${vehiculo.toUpperCase()}:\n`);
            logger.info(`   Análisis Real (✅):  ${datos.real.length} sesiones con 3 tipos`);
            logger.info(`   Sistema:             ${datos.sistema.length} sesiones detectadas`);
            logger.info(`   Diferencia:          ${datos.real.length - datos.sistema.length} sesiones faltantes\n`);

            if (datos.real.length > datos.sistema.length) {
                // Agrupar por fecha
                const porFecha = {};
                datos.real.forEach(s => {
                    if (!porFecha[s.fecha]) {
                        porFecha[s.fecha] = { real: 0, sistema: 0 };
                    }
                    porFecha[s.fecha].real++;
                });

                datos.sistema.forEach(s => {
                    if (!porFecha[s.fecha]) {
                        porFecha[s.fecha] = { real: 0, sistema: 0 };
                    }
                    porFecha[s.fecha].sistema++;
                });

                logger.info('   📅 Detalle por fecha (solo fechas con diferencias):\n');
                for (const [fecha, count] of Object.entries(porFecha).sort()) {
                    if (count.real !== count.sistema) {
                        const [year, month, day] = fecha.split('-');
                        logger.info(`      ${day}/${month}/${year}: Real ${count.real}, Sistema ${count.sistema} → Faltan ${count.real - count.sistema}`);
                    }
                }
                logger.info();
            }
        }

        // Mostrar primeras 10 sesiones faltantes con detalles
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        logger.info('🔍 EJEMPLOS DE SESIONES FALTANTES (primeras 10)');
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

        let mostradas = 0;
        for (const sesionReal of sesionesValidasReal) {
            if (mostradas >= 10) break;

            // Buscar si esta sesión existe en el sistema
            const existe = sessions.some(s => {
                const fecha = s.startTime.toISOString().split('T')[0];
                const horaInicio = s.startTime.toTimeString().split(' ')[0];
                
                return s.Vehicle.identifier === sesionReal.vehiculo &&
                       fecha === sesionReal.fecha &&
                       Math.abs(
                           new Date(`2000-01-01T${horaInicio}`).getTime() - 
                           new Date(`2000-01-01T${sesionReal.inicio}`).getTime()
                       ) < 60000; // Dentro de 1 minuto
            });

            if (!existe) {
                const [year, month, day] = sesionReal.fecha.split('-');
                logger.info(`❌ ${sesionReal.vehiculo.toUpperCase()} - ${day}/${month}/${year} - Sesión ${sesionReal.sesion}`);
                logger.info(`   ${sesionReal.inicio} → ${sesionReal.fin} (${sesionReal.duracion})`);
                logger.info();
                mostradas++;
            }
        }

        // Análisis de por qué faltan
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        logger.info('🔍 POSIBLES CAUSAS');
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

        logger.info('1. 📏 Duración mínima muy alta:');
        logger.info('   Configuración actual: 300s (5 minutos)');
        logger.info('   Análisis real incluye sesiones desde ~30 segundos\n');

        logger.info('2. ⏱️ Umbral de correlación estricto:');
        logger.info('   Configuración actual: 120s (2 minutos)');
        logger.info('   Algunos GPS tardan 3-5 minutos en arrancar\n');

        logger.info('3. 🔄 Sesiones ya existían (duplicados):');
        const duplicados = sesionesValidasReal.length - sessions.length;
        logger.info(`   ${duplicados} sesiones podrían ser rechazadas por duplicado\n`);

        logger.info('💡 SOLUCIONES:\n');
        logger.info('   1. Reducir duración mínima a 10-30 segundos');
        logger.info('   2. Aumentar umbral de correlación a 300s (5 minutos)');
        logger.info('   3. Limpiar BD antes de reprocesar\n');

    } catch (error) {
        logger.error('❌ ERROR:', error.message);
        logger.error(error.stack);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

compararSesionesValidas();

