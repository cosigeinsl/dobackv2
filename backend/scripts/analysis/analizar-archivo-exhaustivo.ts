/**
 * ANÁLISIS EXHAUSTIVO LÍNEA POR LÍNEA DE ARCHIVOS DOBACK
 * 
 * Este script analiza cada archivo en detalle para entender:
 * - Estructura exacta
 * - Patrones
 * - Anomalías
 * - Casos especiales
 */

import fs
const { logger } = require('./scripts/utils/logger'); from 'fs';
import path from 'path';

// Configuración
const VEHICULO = 'doback024';
const FECHA = '20251008';
const BASE_PATH = path.join(__dirname, 'data', 'datosDoback', 'CMadrid', VEHICULO);

interface AnalisisLinea {
    numero: number;
    contenido: string;
    tipo: string; // 'CABECERA_SESION', 'CABECERA_COLUMNAS', 'MARCADOR_TEMPORAL', 'DATOS', 'VACIA', 'DESCONOCIDA'
    campos?: number;
    problemas?: string[];
    notas?: string[];
}

function analizarArchivo(tipo: 'ESTABILIDAD' | 'GPS' | 'ROTATIVO', maxLineas: number = 1000) {
    const nombreArchivo = `${tipo}_DOBACK024_${FECHA}.txt`;
    const rutaArchivo = path.join(BASE_PATH, tipo === 'ESTABILIDAD' ? 'estabilidad' : tipo, nombreArchivo);

    logger.info(`\n${'='.repeat(80)}`);
    logger.info(`📄 ANALIZANDO: ${nombreArchivo}`);
    logger.info(`${'='.repeat(80)}\n`);

    if (!fs.existsSync(rutaArchivo)) {
        logger.error(`❌ Archivo no encontrado: ${rutaArchivo}`);
        return;
    }

    const stats = fs.statSync(rutaArchivo);
    logger.info(`📊 Tamaño: ${(stats.size / 1024).toFixed(2)} KB`);

    const contenido = fs.readFileSync(rutaArchivo, 'utf-8');
    const lineas = contenido.split('\n');

    logger.info(`📊 Total líneas: ${lineas.length.toLocaleString()}`);
    logger.info(`📊 Analizando primeras ${maxLineas} líneas...\n`);

    const analisis: AnalisisLinea[] = [];
    const estadisticas = {
        cabecerasSesion: 0,
        cabecerasColumnas: 0,
        marcadoresTemporales: 0,
        lineasDatos: 0,
        lineasVacias: 0,
        lineasDesconocidas: 0,
        problemasDetectados: 0,
        camposPorLinea: new Map<number, number>()
    };

    let sesionActual = 0;
    let ultimoMarcador: string | null = null;

    for (let i = 0; i < Math.min(maxLineas, lineas.length); i++) {
        const linea = lineas[i];
        const lineaTrim = linea.trim();

        const analisisLinea: AnalisisLinea = {
            numero: i + 1,
            contenido: linea.substring(0, 100) + (linea.length > 100 ? '...' : ''),
            tipo: 'DESCONOCIDA',
            problemas: [],
            notas: []
        };

        // Detectar tipo de línea
        if (!lineaTrim) {
            analisisLinea.tipo = 'VACIA';
            estadisticas.lineasVacias++;
        }
        // Cabecera de sesión
        else if (lineaTrim.startsWith(`${tipo};`)) {
            analisisLinea.tipo = 'CABECERA_SESION';
            estadisticas.cabecerasSesion++;
            sesionActual++;

            // Extraer información de la cabecera
            const match = lineaTrim.match(/(\d{2}\/\d{2}\/\d{4})[\s-](\d{2}:\d{2}:\d{2});(DOBACK\d+);(?:Sesión:)?(\d+)?/);
            if (match) {
                const [_, fecha, hora, vehiculo, numeroSesion] = match;
                analisisLinea.notas?.push(`Fecha: ${fecha}`);
                analisisLinea.notas?.push(`Hora: ${hora}`);
                analisisLinea.notas?.push(`Vehículo: ${vehiculo}`);
                analisisLinea.notas?.push(`Sesión: ${numeroSesion || 'N/A'}`);
            } else {
                analisisLinea.problemas?.push('Formato de cabecera no estándar');
            }
        }
        // Cabecera de columnas
        else if (lineaTrim.startsWith('ax;') || lineaTrim.startsWith('HoraRaspberry') || lineaTrim.startsWith('Fecha-Hora;')) {
            analisisLinea.tipo = 'CABECERA_COLUMNAS';
            estadisticas.cabecerasColumnas++;

            const columnas = lineaTrim.split(';').map(c => c.trim()).filter(c => c);
            analisisLinea.campos = columnas.length;
            analisisLinea.notas?.push(`Columnas: ${columnas.slice(0, 5).join(', ')}...`);
        }
        // Marcador temporal (solo HH:MM:SS)
        else if (lineaTrim.match(/^\d{2}:\d{2}:\d{2}$/)) {
            analisisLinea.tipo = 'MARCADOR_TEMPORAL';
            estadisticas.marcadoresTemporales++;
            ultimoMarcador = lineaTrim;
            analisisLinea.notas?.push(`Marcador: ${lineaTrim}`);
        }
        // Línea de datos
        else if (lineaTrim.includes(';')) {
            analisisLinea.tipo = 'DATOS';
            estadisticas.lineasDatos++;

            const partes = lineaTrim.split(';');
            analisisLinea.campos = partes.length;

            // Registrar distribución de campos
            const count = estadisticas.camposPorLinea.get(partes.length) || 0;
            estadisticas.camposPorLinea.set(partes.length, count + 1);

            // Verificar si tiene datos válidos
            if (tipo === 'GPS' && lineaTrim.includes('sin datos GPS')) {
                analisisLinea.problemas?.push('GPS sin señal');
            }

            // Muestra de valores (primeros 3 campos)
            const muestra = partes.slice(0, 3).map(p => p.trim()).join('; ');
            analisisLinea.notas?.push(`Muestra: ${muestra}...`);

            // Verificar marcador temporal previo
            if (tipo === 'ESTABILIDAD' && !ultimoMarcador && i > 5) {
                analisisLinea.problemas?.push('Datos sin marcador temporal previo');
            }
        }
        else {
            analisisLinea.tipo = 'DESCONOCIDA';
            estadisticas.lineasDesconocidas++;
            analisisLinea.problemas?.push('Tipo de línea no reconocido');
        }

        if (analisisLinea.problemas && analisisLinea.problemas.length > 0) {
            estadisticas.problemasDetectados++;
        }

        analisis.push(analisisLinea);
    }

    // REPORTE DETALLADO
    logger.info(`\n${'='.repeat(80)}`);
    logger.info(`📊 ESTADÍSTICAS GENERALES`);
    logger.info(`${'='.repeat(80)}\n`);

    logger.info(`Total líneas analizadas: ${analisis.length.toLocaleString()}`);
    logger.info(`\nTIPOS DE LÍNEAS:`);
    logger.info(`  Cabeceras de sesión: ${estadisticas.cabecerasSesion}`);
    logger.info(`  Cabeceras de columnas: ${estadisticas.cabecerasColumnas}`);
    logger.info(`  Marcadores temporales: ${estadisticas.marcadoresTemporales}`);
    logger.info(`  Líneas de datos: ${estadisticas.lineasDatos.toLocaleString()}`);
    logger.info(`  Líneas vacías: ${estadisticas.lineasVacias}`);
    logger.info(`  Líneas desconocidas: ${estadisticas.lineasDesconocidas}`);
    logger.info(`  Problemas detectados: ${estadisticas.problemasDetectados}\n`);

    logger.info(`DISTRIBUCIÓN DE CAMPOS:`);
    Array.from(estadisticas.camposPorLinea.entries())
        .sort((a, b) => b[1] - a[1])
        .forEach(([campos, cantidad]) => {
            const porcentaje = (cantidad / estadisticas.lineasDatos * 100).toFixed(2);
            logger.info(`  ${campos} campos: ${cantidad.toLocaleString()} líneas (${porcentaje}%)`);
        });

    // PRIMERAS 50 LÍNEAS DETALLADAS
    logger.info(`\n${'='.repeat(80)}`);
    logger.info(`🔍 PRIMERAS 50 LÍNEAS DETALLADAS`);
    logger.info(`${'='.repeat(80)}\n`);

    for (let i = 0; i < Math.min(50, analisis.length); i++) {
        const a = analisis[i];

        let emoji = '';
        switch (a.tipo) {
            case 'CABECERA_SESION': emoji = '📌'; break;
            case 'CABECERA_COLUMNAS': emoji = '📋'; break;
            case 'MARCADOR_TEMPORAL': emoji = '⏰'; break;
            case 'DATOS': emoji = '📊'; break;
            case 'VACIA': emoji = '⬜'; break;
            default: emoji = '❓';
        }

        logger.info(`${emoji} Línea ${a.numero.toString().padStart(4, ' ')}: [${a.tipo.padEnd(20, ' ')}] ${a.campos ? `(${a.campos} campos)` : ''}`);
        logger.info(`   ${a.contenido}`);

        if (a.notas && a.notas.length > 0) {
            a.notas.forEach(nota => logger.info(`   💡 ${nota}`));
        }

        if (a.problemas && a.problemas.length > 0) {
            a.problemas.forEach(problema => logger.info(`   ⚠️  ${problema}`));
        }

        logger.info();
    }

    // PROBLEMAS DETECTADOS
    const lineasConProblemas = analisis.filter(a => a.problemas && a.problemas.length > 0);
    const problemasAgrupados = new Map<string, number>();

    if (lineasConProblemas.length > 0) {
        logger.info(`${'='.repeat(80)}`);
        logger.info(`⚠️  RESUMEN DE PROBLEMAS (${lineasConProblemas.length} líneas)`);
        logger.info(`${'='.repeat(80)}\n`);

        lineasConProblemas.forEach(l => {
            l.problemas?.forEach(p => {
                const count = problemasAgrupados.get(p) || 0;
                problemasAgrupados.set(p, count + 1);
            });
        });

        Array.from(problemasAgrupados.entries())
            .sort((a, b) => b[1] - a[1])
            .forEach(([problema, cantidad]) => {
                logger.info(`  ${problema}: ${cantidad} ocurrencias`);
            });
    }

    // Guardar análisis completo en archivo
    const nombreSalida = `ANALISIS_DETALLADO_${tipo}_${FECHA}.json`;
    fs.writeFileSync(
        nombreSalida,
        JSON.stringify({
            archivo: nombreArchivo,
            totalLineas: lineas.length,
            lineasAnalizadas: analisis.length,
            estadisticas,
            primerasLineas: analisis.slice(0, 100),
            problemasAgrupados: Array.from(problemasAgrupados.entries())
        }, null, 2)
    );

    logger.info(`\n✅ Análisis guardado en: ${nombreSalida}\n`);
}

// ANALIZAR LOS 3 ARCHIVOS UNO POR UNO
logger.info('\n🔬 ANÁLISIS EXHAUSTIVO DE ARCHIVOS DOBACK');
logger.info('Vehículo: DOBACK024');
logger.info('Fecha: 2025-10-08\n');

logger.info('Este análisis examinará cada archivo línea por línea para entender perfectamente su estructura.\n');

// 1. ROTATIVO (el más simple, empezar por aquí)
analizarArchivo('ROTATIVO', 1000);

// 2. GPS 
analizarArchivo('GPS', 1000);

// 3. ESTABILIDAD (el más complejo)
analizarArchivo('ESTABILIDAD', 1000);

logger.info('\n' + '='.repeat(80));
logger.info('✅ ANÁLISIS EXHAUSTIVO COMPLETADO');
logger.info('='.repeat(80));
logger.info('\nArchivos JSON generados con análisis completo.');
logger.info('Revisar para entender cada patrón y anomalía.\n');

