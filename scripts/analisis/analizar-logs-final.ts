/**
 * Script final para analizar logs - busca líneas individuales con valores clave
 */

import * as fs from 'fs';
import * as path from 'path';

interface Stats {
    correlaciones: number;
    gpsStartLate: number;
    normal: number;
    ratiosVentana: number[];
    ratiosSolape: number[];
    gapsLeading: number[];
    offsetsAplicados: number;
    offsetsBloqueados: number;
    eventosGuardados: number;
    sesiones: number;
}

function analizarLog(archivo: string): Stats {
    const stats: Stats = {
        correlaciones: 0,
        gpsStartLate: 0,
        normal: 0,
        ratiosVentana: [],
        ratiosSolape: [],
        gapsLeading: [],
        offsetsAplicados: 0,
        offsetsBloqueados: 0,
        eventosGuardados: 0,
        sesiones: 0
    };

    const contenido = fs.readFileSync(archivo, 'utf-8');
    const lineas = contenido.split('\n');

    let enBloqueCorrelacion = false;
    let jsonBuffer = '';
    let braceCount = 0;

    for (const linea of lineas) {
        const cleanLine = linea.replace(/\x1B\[[0-9;]*[a-zA-Z]/g, '');

        // Detectar inicio de bloque de correlación
        if (cleanLine.includes('[CORRELACIÓN GPS]')) {
            enBloqueCorrelacion = true;
            jsonBuffer = '';
            braceCount = 0;
            stats.correlaciones++;
            continue;
        }

        // Acumular JSON
        if (enBloqueCorrelacion) {
            if (cleanLine.trim().startsWith('{')) {
                jsonBuffer = cleanLine + '\n';
                braceCount = 1;
            } else if (jsonBuffer) {
                jsonBuffer += cleanLine + '\n';
                braceCount += (cleanLine.match(/\{/g) || []).length;
                braceCount -= (cleanLine.match(/\}/g) || []).length;
            }

            // Si cerramos el JSON
            if (braceCount === 0 && jsonBuffer.trim().endsWith('}')) {
                try {
                    const json = JSON.parse(jsonBuffer.trim());
                    if (json.categoriaCorrelacion === 'GPS_START_LATE') stats.gpsStartLate++;
                    if (json.categoriaCorrelacion === 'NORMAL') stats.normal++;
                    if (json.ratioVentana !== null && json.ratioVentana !== undefined) {
                        stats.ratiosVentana.push(json.ratioVentana);
                    }
                    if (json.ratioVentanaEnSolape !== null && json.ratioVentanaEnSolape !== undefined) {
                        stats.ratiosSolape.push(json.ratioVentanaEnSolape);
                    }
                    if (json.leadingGapSec !== null && json.leadingGapSec !== undefined) {
                        stats.gapsLeading.push(json.leadingGapSec);
                    }
                    if (json.offsetApplied) stats.offsetsAplicados++;
                } catch (e) {
                    // Ignorar
                }
                enBloqueCorrelacion = false;
                jsonBuffer = '';
            }
        }

        // Buscar offsets bloqueados
        if (cleanLine.includes('Offset bloqueado: gap de arranque')) {
            stats.offsetsBloqueados++;
        }

        // Buscar eventos guardados
        const eventosMatch = cleanLine.match(/Guardados (\d+) eventos/);
        if (eventosMatch) {
            stats.eventosGuardados += parseInt(eventosMatch[1]);
            stats.sesiones++;
        }
    }

    return stats;
}

async function main() {
    const logsDir = path.join(process.cwd(), 'logs');
    const archivos = fs.readdirSync(logsDir)
        .filter(f => f.startsWith('backend_') && f.endsWith('.log'))
        .sort()
        .reverse()
        .slice(0, 5);

    console.log('📊 Analizando logs del backend...\n');

    const totalStats: Stats = {
        correlaciones: 0,
        gpsStartLate: 0,
        normal: 0,
        ratiosVentana: [],
        ratiosSolape: [],
        gapsLeading: [],
        offsetsAplicados: 0,
        offsetsBloqueados: 0,
        eventosGuardados: 0,
        sesiones: 0
    };

    for (const archivo of archivos) {
        const ruta = path.join(logsDir, archivo);
        try {
            console.log(`📄 Analizando ${archivo}...`);
            const stats = analizarLog(ruta);
            totalStats.correlaciones += stats.correlaciones;
            totalStats.gpsStartLate += stats.gpsStartLate;
            totalStats.normal += stats.normal;
            totalStats.ratiosVentana.push(...stats.ratiosVentana);
            totalStats.ratiosSolape.push(...stats.ratiosSolape);
            totalStats.gapsLeading.push(...stats.gapsLeading);
            totalStats.offsetsAplicados += stats.offsetsAplicados;
            totalStats.offsetsBloqueados += stats.offsetsBloqueados;
            totalStats.eventosGuardados += stats.eventosGuardados;
            totalStats.sesiones += stats.sesiones;
        } catch (error: any) {
            console.error(`❌ Error: ${error.message}`);
        }
    }

    const calcStats = (arr: number[]) => {
        if (arr.length === 0) return { mean: 0, median: 0, min: 0, max: 0, p90: 0 };
        const sorted = [...arr].sort((a, b) => a - b);
        return {
            mean: arr.reduce((a, b) => a + b, 0) / arr.length,
            median: sorted[Math.floor(sorted.length / 2)],
            min: sorted[0],
            max: sorted[sorted.length - 1],
            p90: sorted[Math.floor(sorted.length * 0.9)]
        };
    };

    console.log('\n' + '='.repeat(80));
    console.log('📊 REPORTE DE ESTADÍSTICAS - LOGS BACKEND');
    console.log('='.repeat(80) + '\n');

    console.log('🔗 CORRELACIÓN GPS:');
    console.log(`   Total correlaciones: ${totalStats.correlaciones}`);
    console.log(`   ✅ Normal: ${totalStats.normal}`);
    console.log(`   🟡 GPS empieza tarde: ${totalStats.gpsStartLate} (${totalStats.correlaciones > 0 ? ((totalStats.gpsStartLate / totalStats.correlaciones) * 100).toFixed(1) : 0}%)\n`);

    if (totalStats.ratiosVentana.length > 0) {
        const rv = calcStats(totalStats.ratiosVentana);
        console.log(`   Ratio Ventana (global):`);
        console.log(`     Media: ${(rv.mean * 100).toFixed(1)}% | Mediana: ${(rv.median * 100).toFixed(1)}%`);
        console.log(`     Rango: ${(rv.min * 100).toFixed(1)}% - ${(rv.max * 100).toFixed(1)}% | P90: ${(rv.p90 * 100).toFixed(1)}%\n`);
    }

    if (totalStats.ratiosSolape.length > 0) {
        const rs = calcStats(totalStats.ratiosSolape);
        console.log(`   Ratio Ventana (en solape):`);
        console.log(`     Media: ${(rs.mean * 100).toFixed(1)}% | Mediana: ${(rs.median * 100).toFixed(1)}%`);
        console.log(`     Rango: ${(rs.min * 100).toFixed(1)}% - ${(rs.max * 100).toFixed(1)}% | P90: ${(rs.p90 * 100).toFixed(1)}%\n`);
    }

    if (totalStats.gapsLeading.length > 0) {
        const gl = calcStats(totalStats.gapsLeading);
        console.log(`   Gaps de arranque (leading gaps):`);
        console.log(`     Media: ${gl.mean.toFixed(1)}s (${(gl.mean / 60).toFixed(1)} min)`);
        console.log(`     Mediana: ${gl.median.toFixed(1)}s (${(gl.median / 60).toFixed(1)} min)`);
        console.log(`     P90: ${gl.p90.toFixed(1)}s (${(gl.p90 / 60).toFixed(1)} min)`);
        console.log(`     Rango: ${gl.min.toFixed(1)}s - ${gl.max.toFixed(1)}s\n`);
    }

    console.log('⚙️ COMPENSACIÓN DE OFFSET:');
    console.log(`   Offsets aplicados: ${totalStats.offsetsAplicados}`);
    console.log(`   Offsets bloqueados (gap de arranque): ${totalStats.offsetsBloqueados}\n`);

    console.log('🎯 EVENTOS:');
    console.log(`   Total guardados: ${totalStats.eventosGuardados}`);
    console.log(`   Sesiones procesadas: ${totalStats.sesiones}`);
    if (totalStats.sesiones > 0) {
        console.log(`   Promedio por sesión: ${(totalStats.eventosGuardados / totalStats.sesiones).toFixed(2)} eventos\n`);
    }

    console.log('='.repeat(80));
    console.log('✅ Análisis completado\n');
}

main().catch(console.error);
