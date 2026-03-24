/**
 * ANÁLISIS COMPLETO DE TODOS LOS ARCHIVOS
 * 
 * Este script analiza TODOS los archivos de TODOS los vehículos
 * para entender patrones globales, variaciones entre días y vehículos
 */

import fs from 'fs';
import path from 'path';
import { logger } from '../../src/config/logger';

const BASE_PATH = path.join(__dirname, 'data', 'datosDoback', 'CMadrid');

interface ResumenArchivo {
    vehiculo: string;
    fecha: string;
    tipo: string;
    nombreArchivo: string;
    tamañoKB: number;
    totalLineas: number;
    sesionesDetectadas: number;
    calidadDatos: number; // %
    problemas: string[];
}

function analizarArchivoCompleto(rutaArchivo: string): ResumenArchivo | null {
    try {
        const stats = fs.statSync(rutaArchivo);
        const nombreArchivo = path.basename(rutaArchivo);

        // Extraer metadatos del nombre
        const match = nombreArchivo.match(/^(ESTABILIDAD|GPS|ROTATIVO)_(DOBACK\d+)_(\d{8})\.txt$/);
        if (!match) {
            return null;
        }

        const [_, tipo, vehiculo, fechaStr] = match;
        const fecha = `${fechaStr.substring(6, 8)}/${fechaStr.substring(4, 6)}/${fechaStr.substring(0, 4)}`;

        // Leer archivo
        const contenido = fs.readFileSync(rutaArchivo, 'utf-8');
        const lineas = contenido.split('\n');

        // Detectar sesiones
        let sesiones = 0;
        let lineasDatos = 0;
        let lineasProblema = 0;
        const problemas: string[] = [];

        for (const linea of lineas) {
            const lineaTrim = linea.trim();
            if (!lineaTrim) continue;

            // Detectar cabeceras de sesión
            if (lineaTrim.startsWith(`${tipo};`)) {
                sesiones++;
            }

            // Contar líneas de datos y problemas
            if (tipo === 'GPS') {
                if (lineaTrim.includes('sin datos GPS')) {
                    lineasProblema++;
                } else if (lineaTrim.includes(',') && !lineaTrim.startsWith('GPS;') && !lineaTrim.startsWith('HoraRaspberry')) {
                    lineasDatos++;
                }

                // Detectar timestamps corruptos
                if (lineaTrim.match(/\d{2}:\d{2}:\./)) {
                    problemas.push('Timestamp corrupto detectado');
                }
                if (lineaTrim.match(/2[4-9]:\d{2}:\d{2}/)) {
                    problemas.push('Hora inválida (>24h)');
                }
            } else if (tipo === 'ESTABILIDAD') {
                if (lineaTrim.includes(';') && !lineaTrim.startsWith('ESTABILIDAD;') && !lineaTrim.startsWith('ax;') && !lineaTrim.match(/^\d{2}:\d{2}:\d{2}$/)) {
                    lineasDatos++;
                }
            } else if (tipo === 'ROTATIVO') {
                if (lineaTrim.includes(';') && !lineaTrim.startsWith('ROTATIVO;') && !lineaTrim.startsWith('Fecha-Hora;')) {
                    lineasDatos++;
                }
            }
        }

        // Calcular calidad
        const totalLineasSignificativas = lineasDatos + lineasProblema;
        const calidadDatos = totalLineasSignificativas > 0
            ? (lineasDatos / totalLineasSignificativas) * 100
            : 100;

        return {
            vehiculo,
            fecha,
            tipo,
            nombreArchivo,
            tamañoKB: stats.size / 1024,
            totalLineas: lineas.length,
            sesionesDetectadas: sesiones || 1,
            calidadDatos: Math.round(calidadDatos),
            problemas: problemas.length > 0 ? [...new Set(problemas)] : []
        };

    } catch (error) {
        logger.error(`Error analizando ${rutaArchivo}: ${error instanceof Error ? error.message : String(error)}`);
        return null;
    }
}

function explorarDirectorio(dir: string, archivos: ResumenArchivo[] = []): ResumenArchivo[] {
    const items = fs.readdirSync(dir);

    for (const item of items) {
        const rutaCompleta = path.join(dir, item);
        const stats = fs.statSync(rutaCompleta);

        if (stats.isDirectory()) {
            explorarDirectorio(rutaCompleta, archivos);
        } else if (item.endsWith('.txt')) {
            const resumen = analizarArchivoCompleto(rutaCompleta);
            if (resumen) {
                archivos.push(resumen);
            }
        }
    }

    return archivos;
}

logger.info('🔬 ANÁLISIS COMPLETO DE TODOS LOS ARCHIVOS DOBACK\n');
logger.info('Escaneando directorio:', BASE_PATH);
logger.info('\n' + '='.repeat(100) + '\n');

const todosLosArchivos = explorarDirectorio(BASE_PATH);

logger.info(`✅ Total de archivos encontrados: ${todosLosArchivos.length}\n`);

// Agrupar por vehículo
const porVehiculo = new Map<string, ResumenArchivo[]>();
todosLosArchivos.forEach(a => {
    if (!porVehiculo.has(a.vehiculo)) {
        porVehiculo.set(a.vehiculo, []);
    }
    porVehiculo.get(a.vehiculo)!.push(a);
});

logger.info('📊 VEHÍCULOS ENCONTRADOS:\n');
porVehiculo.forEach((archivos, vehiculo) => {
    logger.info(`  ${vehiculo}: ${archivos.length} archivos`);

    // Contar por tipo
    const estabilidad = archivos.filter(a => a.tipo === 'ESTABILIDAD').length;
    const gps = archivos.filter(a => a.tipo === 'GPS').length;
    const rotativo = archivos.filter(a => a.tipo === 'ROTATIVO').length;

    logger.info(`    ESTABILIDAD: ${estabilidad}, GPS: ${gps}, ROTATIVO: ${rotativo}`);

    // Fechas
    const fechas = [...new Set(archivos.map(a => a.fecha))].sort();
    logger.info(`    Fechas: ${fechas.join(', ')}\n`);
});

// Tabla completa de archivos
logger.info('\n' + '='.repeat(100));
logger.info('📋 TABLA COMPLETA DE ARCHIVOS\n');

logger.info('VEHÍCULO'.padEnd(12) + 'FECHA'.padEnd(12) + 'TIPO'.padEnd(15) + 'TAMAÑO'.padEnd(12) + 'LÍNEAS'.padEnd(10) + 'SESIONES'.padEnd(10) + 'CALIDAD'.padEnd(10) + 'PROBLEMAS');
logger.info('-'.repeat(100));

todosLosArchivos
    .sort((a, b) => {
        if (a.vehiculo !== b.vehiculo) return a.vehiculo.localeCompare(b.vehiculo);
        if (a.fecha !== b.fecha) return a.fecha.localeCompare(b.fecha);
        return a.tipo.localeCompare(b.tipo);
    })
    .forEach(a => {
        const tamaño = `${a.tamañoKB.toFixed(1)} KB`;
        const calidad = `${a.calidadDatos}%`;
        const problemas = a.problemas.length > 0 ? a.problemas.join(', ') : '-';

        logger.info(
            a.vehiculo.padEnd(12) +
            a.fecha.padEnd(12) +
            a.tipo.padEnd(15) +
            tamaño.padEnd(12) +
            a.totalLineas.toString().padEnd(10) +
            a.sesionesDetectadas.toString().padEnd(10) +
            calidad.padEnd(10) +
            problemas
        );
    });

// Estadísticas agregadas
logger.info('\n' + '='.repeat(100));
logger.info('📊 ESTADÍSTICAS AGREGADAS\n');

const totalEstabilidad = todosLosArchivos.filter(a => a.tipo === 'ESTABILIDAD');
const totalGPS = todosLosArchivos.filter(a => a.tipo === 'GPS');
const totalRotativo = todosLosArchivos.filter(a => a.tipo === 'ROTATIVO');

logger.info(`ARCHIVOS POR TIPO:`);
logger.info(`  ESTABILIDAD: ${totalEstabilidad.length} archivos`);
logger.info(`  GPS: ${totalGPS.length} archivos`);
logger.info(`  ROTATIVO: ${totalRotativo.length} archivos\n`);

logger.info(`TAMAÑO PROMEDIO:`);
logger.info(`  ESTABILIDAD: ${(totalEstabilidad.reduce((sum, a) => sum + a.tamañoKB, 0) / totalEstabilidad.length).toFixed(2)} KB`);
logger.info(`  GPS: ${(totalGPS.reduce((sum, a) => sum + a.tamañoKB, 0) / totalGPS.length).toFixed(2)} KB`);
logger.info(`  ROTATIVO: ${(totalRotativo.reduce((sum, a) => sum + a.tamañoKB, 0) / totalRotativo.length).toFixed(2)} KB\n`);

logger.info(`SESIONES PROMEDIO POR ARCHIVO:`);
logger.info(`  ESTABILIDAD: ${(totalEstabilidad.reduce((sum, a) => sum + a.sesionesDetectadas, 0) / totalEstabilidad.length).toFixed(1)}`);
logger.info(`  GPS: ${(totalGPS.reduce((sum, a) => sum + a.sesionesDetectadas, 0) / totalGPS.length).toFixed(1)}`);
logger.info(`  ROTATIVO: ${(totalRotativo.reduce((sum, a) => sum + a.sesionesDetectadas, 0) / totalRotativo.length).toFixed(1)}\n`);

logger.info(`CALIDAD PROMEDIO GPS:`);
const calidadPromedioGPS = totalGPS.reduce((sum, a) => sum + a.calidadDatos, 0) / totalGPS.length;
logger.info(`  ${calidadPromedioGPS.toFixed(2)}%\n`);

// Archivos con problemas
const archivosConProblemas = todosLosArchivos.filter(a => a.problemas.length > 0);
if (archivosConProblemas.length > 0) {
    logger.info('⚠️  ARCHIVOS CON PROBLEMAS:\n');
    archivosConProblemas.forEach(a => {
        logger.info(`  ${a.vehiculo} ${a.fecha} ${a.tipo}:`);
        a.problemas.forEach(p => logger.info(`    - ${p}`));
    });
}

// Guardar resumen completo
const resumenCompleto = {
    fechaAnalisis: new Date().toISOString(),
    totalArchivos: todosLosArchivos.length,
    vehiculos: Array.from(porVehiculo.keys()),
    resumenPorVehiculo: Array.from(porVehiculo.entries()).map(([vehiculo, archivos]) => ({
        vehiculo,
        totalArchivos: archivos.length,
        fechas: [...new Set(archivos.map(a => a.fecha))].sort(),
        tipos: {
            estabilidad: archivos.filter(a => a.tipo === 'ESTABILIDAD').length,
            gps: archivos.filter(a => a.tipo === 'GPS').length,
            rotativo: archivos.filter(a => a.tipo === 'ROTATIVO').length
        }
    })),
    archivos: todosLosArchivos
};

fs.writeFileSync(
    'RESUMEN_COMPLETO_TODOS_ARCHIVOS.json',
    JSON.stringify(resumenCompleto, null, 2)
);

logger.info('\n' + '='.repeat(100));
logger.info('✅ ANÁLISIS COMPLETO GUARDADO EN: RESUMEN_COMPLETO_TODOS_ARCHIVOS.json\n');

