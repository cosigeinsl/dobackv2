/**
 * 📊 COMPARAR CON MISMO FILTRO
 * 
 * Filtrar análisis real con las MISMAS condiciones:
 * - GPS obligatorio (3 tipos)
 * - Duración >= 300 segundos (5 minutos)
 * 
 * Y comparar si coinciden con las detectadas por el sistema
 */

const fs = require('fs');
const { PrismaClient } = require('@prisma/client');
const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

// Convertir "1 h 4 m 48 s" a segundos
function parseDuration(duracionStr) {
    let totalSeconds = 0;
    
    const hMatch = duracionStr.match(/(\d+)\s*h/);
    const mMatch = duracionStr.match(/(\d+)\s*m/);
    const sMatch = duracionStr.match(/(\d+)\s*s/);
    
    if (hMatch) totalSeconds += parseInt(hMatch[1]) * 3600;
    if (mMatch) totalSeconds += parseInt(mMatch[1]) * 60;
    if (sMatch) totalSeconds += parseInt(sMatch[1]);
    
    return totalSeconds;
}

async function compararConMismoFiltro() {
    logger.info('📊 COMPARACIÓN CON MISMO FILTRO (GPS + >= 5 MIN)\n');
    logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    try {
        // Leer análisis real
        const analisisReal = fs.readFileSync('resumendoback/Analisis_Sesiones_CMadrid_real.md', 'utf8');

        // Extraer SOLO sesiones ✅ con >= 5 minutos
        const sesionesValidasReal = [];
        const lineas = analisisReal.split('\n');
        
        let vehiculoActual = null;
        let fechaActual = null;
        let sesionActual = null;
        let tieneEstabilidad = false;
        let tieneGPS = false;
        let tieneRotativo = false;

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
                sesionActual = parseInt(matchSesion[1]);
                tieneEstabilidad = false;
                tieneGPS = false;
                tieneRotativo = false;
            }

            // Detectar tipo de archivo
            if (linea.includes('**ESTABILIDAD:**') && linea.includes('✅')) tieneEstabilidad = true;
            if (linea.includes('**GPS:**') && linea.includes('✅')) tieneGPS = true;
            if (linea.includes('**ROTATIVO:**') && linea.includes('✅')) tieneRotativo = true;

            // Detectar resumen de sesión
            if (linea.includes('**Resumen sesión:**') && sesionActual) {
                const esValida = linea.includes('✅');
                
                if (esValida && tieneEstabilidad && tieneGPS && tieneRotativo) {
                    const matchInicio = linea.match(/inicio (\d{2}):(\d{2}):(\d{2})/);
                    const matchFin = linea.match(/fin (\d{2}):(\d{2}):(\d{2})/);
                    const matchDuracion = linea.match(/duración ([\d\s\w]+)/);
                    
                    if (matchInicio && matchFin && matchDuracion) {
                        const duracionSegundos = parseDuration(matchDuracion[1]);
                        
                        // FILTRO: Solo >= 5 minutos (300 segundos)
                        if (duracionSegundos >= 300) {
                            sesionesValidasReal.push({
                                vehiculo: vehiculoActual,
                                fecha: fechaActual,
                                sesion: sesionActual,
                                inicio: `${matchInicio[1]}:${matchInicio[2]}:${matchInicio[3]}`,
                                fin: `${matchFin[1]}:${matchFin[2]}:${matchFin[3]}`,
                                duracion: matchDuracion[1].trim(),
                                duracionSegundos
                            });
                        }
                    }
                }
            }
        }

        logger.info(`✅ Sesiones del análisis real (GPS + >= 5 min): ${sesionesValidasReal.length}\n`);

        // Obtener sesiones del sistema
        const sessions = await prisma.session.findMany({
            include: {
                Vehicle: true
            },
            orderBy: {
                startTime: 'asc'
            }
        });

        logger.info(`💾 Sesiones detectadas por el sistema: ${sessions.length}\n`);
        logger.info(`📉 Diferencia: ${sesionesValidasReal.length - sessions.length} sesiones\n`);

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
            const vehiculo = s.Vehicle.identifier.toLowerCase(); // ✅ Comparar en minúsculas
            if (porVehiculo[vehiculo]) {
                const fecha = s.startTime.toISOString().split('T')[0];
                const hora = s.startTime.toTimeString().split(' ')[0];
                const fin = s.endTime ? s.endTime.toTimeString().split(' ')[0] : 'N/A';
                const durMin = s.endTime ? Math.round((s.endTime - s.startTime) / 1000 / 60) : 0;
                porVehiculo[vehiculo].sistema.push({
                    fecha,
                    inicio: hora,
                    fin,
                    duracionMin: durMin,
                    sessionNumber: s.sessionNumber
                });
            }
        });

        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        logger.info('📊 COMPARACIÓN POR VEHÍCULO (GPS + >= 5 MIN)');
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

        for (const [vehiculo, datos] of Object.entries(porVehiculo)) {
            logger.info(`🚗 ${vehiculo.toUpperCase()}:\n`);
            logger.info(`   Análisis Real (✅ >= 5min):  ${datos.real.length} sesiones`);
            logger.info(`   Sistema detectó:             ${datos.sistema.length} sesiones`);
            
            const diff = datos.real.length - datos.sistema.length;
            if (diff === 0) {
                logger.info(`   ✅ COINCIDEN PERFECTAMENTE\n`);
            } else {
                logger.info(`   ❌ Diferencia: ${diff} sesiones\n`);
            }
        }

        // Comparación detallada de las primeras 10 sesiones de cada vehículo
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        logger.info('🔍 DETALLE: PRIMERAS SESIONES DE CADA VEHÍCULO');
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

        for (const [vehiculo, datos] of Object.entries(porVehiculo)) {
            if (datos.real.length === 0) continue;

            logger.info(`🚗 ${vehiculo.toUpperCase()}\n`);
            logger.info(`   📋 ANÁLISIS REAL (primeras 5):\n`);
            
            datos.real.slice(0, 5).forEach((s, i) => {
                const [y, m, d] = s.fecha.split('-');
                logger.info(`      ${i + 1}. ${d}/${m}/${y} - Sesión ${s.sesion}: ${s.inicio} → ${s.fin} (${s.duracion})`);
            });
            
            logger.info(`\n   💾 SISTEMA DETECTÓ (primeras 5):\n`);
            
            if (datos.sistema.length === 0) {
                logger.info(`      ⚠️  Ninguna sesión detectada\n`);
            } else {
                datos.sistema.slice(0, 5).forEach((s, i) => {
                    const fecha = s.startTime.toISOString().split('T')[0];
                    const [y, m, d] = fecha.split('-');
                    const inicio = s.startTime.toTimeString().split(' ')[0];
                    const fin = s.endTime ? s.endTime.toTimeString().split(' ')[0] : 'N/A';
                    const durMin = s.endTime ? Math.round((s.endTime - s.startTime) / 1000 / 60) : 0;
                    logger.info(`      ${i + 1}. ${d}/${m}/${y}: ${inicio} → ${fin} (${durMin} min)`);
                });
                logger.info();
            }
        }

        // Resumen final
        const totalReal = sesionesValidasReal.length;
        const totalSistema = sessions.length;

        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        logger.info('📊 RESUMEN FINAL');
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

        logger.info(`   Análisis Real (GPS + >= 5min):  ${totalReal} sesiones`);
        logger.info(`   Sistema actual:                  ${totalSistema} sesiones`);
        logger.info(`   Diferencia:                      ${totalReal - totalSistema} sesiones\n`);

        if (totalReal === totalSistema) {
            logger.info('   ✅ ¡COINCIDENCIA PERFECTA!\n');
            logger.info('   El sistema detecta exactamente las mismas sesiones\n');
            logger.info('   que el análisis real con los mismos filtros.\n');
        } else {
            const porcentaje = ((totalSistema / totalReal) * 100).toFixed(1);
            logger.info(`   📉 Cobertura: ${porcentaje}%\n`);
            
            if (totalSistema < totalReal) {
                logger.info('   ❌ El sistema detecta MENOS sesiones\n');
                logger.info('   Posibles causas:\n');
                logger.info('   • Umbral de correlación muy estricto (120s vs 300s necesario)');
                logger.info('   • Sesiones muy cortas cerca de 5 min rechazadas por redondeo');
                logger.info('   • Problemas de parsing en fechas/timestamps\n');
            } else {
                logger.info('   ⚠️  El sistema detecta MÁS sesiones (posible sobre-detección)\n');
            }
        }

    } catch (error) {
        logger.error('❌ ERROR:', error.message);
        logger.error(error.stack);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

compararConMismoFiltro();

