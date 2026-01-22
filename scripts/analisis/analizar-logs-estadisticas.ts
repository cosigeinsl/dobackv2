/**
 * Script para analizar logs del backend y extraer estadísticas
 * Analiza: correlación GPS, eventos, errores, gaps, offsets, etc.
 */

import * as fs from 'fs';
import * as path from 'path';
import { createInterface } from 'readline';

interface EstadisticasLog {
    archivo: string;
    fecha: string;
    sesiones: {
        total: number;
        conEventos: number;
        sinEventos: number;
    };
    correlacion: {
        total: number;
        casos: {
            normal: number;
            gpsStartLate: number;
            offsetConst: number;
            gpsIntermittent: number;
            geoFilterIssue: number;
            gpsNoisy: number;
        };
        ratios: {
            ventana: number[];
            ventanaEnSolape: number[];
            final: number[];
        };
        gaps: {
            leading: number[];
            trailing: number[];
        };
        offsets: {
            aplicados: number;
            bloqueados: number;
            medianos: number[];
        };
    };
    eventos: {
        totalDetectados: number;
        totalGuardados: number;
        porSesion: number[];
    };
    errores: {
        total: number;
        tipos: Record<string, number>;
    };
    warnings: {
        total: number;
        tipos: Record<string, number>;
    };
}

function parsearLog(archivo: string): Promise<EstadisticasLog> {
    return new Promise((resolve, reject) => {
        const stats: EstadisticasLog = {
            archivo: path.basename(archivo),
            fecha: path.basename(archivo).replace('backend_', '').replace('.log', ''),
            sesiones: { total: 0, conEventos: 0, sinEventos: 0 },
            correlacion: {
                total: 0,
                casos: {
                    normal: 0,
                    gpsStartLate: 0,
                    offsetConst: 0,
                    gpsIntermittent: 0,
                    geoFilterIssue: 0,
                    gpsNoisy: 0
                },
                ratios: {
                    ventana: [],
                    ventanaEnSolape: [],
                    final: []
                },
                gaps: {
                    leading: [],
                    trailing: []
                },
                offsets: {
                    aplicados: 0,
                    bloqueados: 0,
                    medianos: []
                }
            },
            eventos: {
                totalDetectados: 0,
                totalGuardados: 0,
                porSesion: []
            },
            errores: { total: 0, tipos: {} },
            warnings: { total: 0, tipos: {} }
        };

        const stream = fs.createReadStream(archivo, { encoding: 'utf-8' });
        const rl = createInterface({ input: stream, crlfDelay: Infinity });

        let jsonBuffer = '';
        let collectingJson: string | false = false;
        let braceCount = 0;
        let nextLineIsJson = false;

        rl.on('line', (line) => {
            // Limpiar ANSI codes
            const cleanLine = line.replace(/\x1B\[[0-9;]*[a-zA-Z]/g, '');

            // Correlación GPS - JSON en múltiples líneas
            if (cleanLine.includes('[CORRELACIÓN GPS]')) {
                stats.correlacion.total++;
                nextLineIsJson = true;
                collectingJson = 'correlacion';
                jsonBuffer = '';
                braceCount = 0;
                return;
            }

            // Eventos - también puede estar en múltiples líneas
            if (cleanLine.includes('[EVENTOS ESTABILIDAD]')) {
                nextLineIsJson = true;
                collectingJson = 'eventos';
                jsonBuffer = '';
                braceCount = 0;
                return;
            }

            // Si esperamos JSON en la siguiente línea y esta línea empieza con {
            if (nextLineIsJson && cleanLine.trim().startsWith('{')) {
                nextLineIsJson = false;
                jsonBuffer = cleanLine + '\n';
                braceCount = 1;
                return;
            }

            // Acumular líneas del JSON
            if (collectingJson && jsonBuffer) {
                jsonBuffer += cleanLine + '\n';
                braceCount += (cleanLine.match(/\{/g) || []).length;
                braceCount -= (cleanLine.match(/\}/g) || []).length;
                
                // Si llegamos al final del JSON
                if (braceCount === 0 && jsonBuffer.trim().endsWith('}')) {
                    const tipo = collectingJson;
                    collectingJson = false;
                    nextLineIsJson = false;
                    try {
                        const json = JSON.parse(jsonBuffer.trim());
                        
                        if (tipo === 'correlacion') {
                        
                        // Categoría
                        if (json.categoriaCorrelacion) {
                            const cat = json.categoriaCorrelacion;
                            if (cat === 'NORMAL') stats.correlacion.casos.normal++;
                            else if (cat === 'GPS_START_LATE') stats.correlacion.casos.gpsStartLate++;
                            else if (cat === 'OFFSET_CONST') stats.correlacion.casos.offsetConst++;
                            else if (cat === 'GPS_INTERMITTENT') stats.correlacion.casos.gpsIntermittent++;
                            else if (cat === 'GEO_FILTER_ISSUE') stats.correlacion.casos.geoFilterIssue++;
                            else if (cat === 'GPS_NOISY') stats.correlacion.casos.gpsNoisy++;
                        }
                        
                        // Ratios
                        if (json.ratioVentana !== null && json.ratioVentana !== undefined) {
                            stats.correlacion.ratios.ventana.push(json.ratioVentana);
                        }
                        if (json.ratioVentanaEnSolape !== null && json.ratioVentanaEnSolape !== undefined) {
                            stats.correlacion.ratios.ventanaEnSolape.push(json.ratioVentanaEnSolape);
                        }
                        if (json.ratioFinal !== null && json.ratioFinal !== undefined) {
                            stats.correlacion.ratios.final.push(json.ratioFinal);
                        }
                        
                        // Gaps
                        if (json.leadingGapSec !== null && json.leadingGapSec !== undefined) {
                            stats.correlacion.gaps.leading.push(json.leadingGapSec);
                        }
                        if (json.trailingGapSec !== null && json.trailingGapSec !== undefined) {
                            stats.correlacion.gaps.trailing.push(json.trailingGapSec);
                        }
                        
                        // Offsets
                        if (json.offsetApplied) {
                            stats.correlacion.offsets.aplicados++;
                        }
                        if (json.estimatedOffsetMsMedian !== null && json.estimatedOffsetMsMedian !== undefined) {
                            stats.correlacion.offsets.medianos.push(json.estimatedOffsetMsMedian / 1000); // Convertir a segundos
                        }
                        } else if (tipo === 'eventos') {
                            // Procesar eventos
                            if (json.eventos_detectados) stats.eventos.totalDetectados += json.eventos_detectados;
                            if (json.eventos_guardados !== undefined) {
                                stats.eventos.totalGuardados += json.eventos_guardados;
                                stats.eventos.porSesion.push(json.eventos_guardados);
                            }
                            if (json.eventos_guardados > 0) {
                                stats.sesiones.conEventos++;
                            } else {
                                stats.sesiones.sinEventos++;
                            }
                            stats.sesiones.total++;
                        }
                    } catch (e) {
                        // Ignorar errores de parsing JSON
                    }
                    jsonBuffer = '';
                }
                return;
            }

            // Offset bloqueado
            if (cleanLine.includes('[COMPENSACIÓN OFFSET]') && cleanLine.includes('bloqueado')) {
                stats.correlacion.offsets.bloqueados++;
            }

            // Eventos ya se maneja arriba con el buffer JSON

            // Errores
            if (cleanLine.includes('error:') || cleanLine.includes('Error') || cleanLine.includes('❌')) {
                stats.errores.total++;
                const errorType = cleanLine.match(/Error[:\s]+([^:]+)/)?.[1]?.trim() || 'Desconocido';
                stats.errores.tipos[errorType] = (stats.errores.tipos[errorType] || 0) + 1;
            }

            // Warnings
            if (cleanLine.includes('warn:') || cleanLine.includes('⚠️')) {
                stats.warnings.total++;
                const warningType = cleanLine.match(/⚠️[^\]]*\]?\s*([^:]+)/)?.[1]?.trim() || 'Desconocido';
                stats.warnings.tipos[warningType] = (stats.warnings.tipos[warningType] || 0) + 1;
            }
        });

        rl.on('close', () => {
            resolve(stats);
        });

        rl.on('error', (err) => {
            reject(err);
        });
    });
}

function calcularEstadisticas(numeros: number[]): {
    min: number;
    max: number;
    mean: number;
    median: number;
    p25: number;
    p75: number;
    p90: number;
} {
    if (numeros.length === 0) {
        return { min: 0, max: 0, mean: 0, median: 0, p25: 0, p75: 0, p90: 0 };
    }

    const sorted = [...numeros].sort((a, b) => a - b);
    const min = sorted[0];
    const max = sorted[sorted.length - 1];
    const mean = numeros.reduce((a, b) => a + b, 0) / numeros.length;
    const median = sorted[Math.floor(sorted.length / 2)];
    const p25 = sorted[Math.floor(sorted.length * 0.25)];
    const p75 = sorted[Math.floor(sorted.length * 0.75)];
    const p90 = sorted[Math.floor(sorted.length * 0.90)];

    return { min, max, mean, median, p25, p75, p90 };
}

async function main() {
    const logsDir = path.join(process.cwd(), 'logs');
    const archivos = fs.readdirSync(logsDir)
        .filter(f => f.startsWith('backend_') && f.endsWith('.log'))
        .sort()
        .reverse() // Más recientes primero
        .slice(0, 5); // Últimos 5 logs

    console.log('📊 Analizando logs del backend...\n');
    console.log(`Archivos a analizar: ${archivos.length}\n`);

    const todasLasStats: EstadisticasLog[] = [];

    for (const archivo of archivos) {
        const rutaCompleta = path.join(logsDir, archivo);
        try {
            console.log(`📄 Analizando ${archivo}...`);
            const stats = await parsearLog(rutaCompleta);
            todasLasStats.push(stats);
        } catch (error: any) {
            console.error(`❌ Error analizando ${archivo}: ${error.message}`);
        }
    }

    // Agregar estadísticas
    const agregadas = {
        totalSesiones: 0,
        sesionesConEventos: 0,
        sesionesSinEventos: 0,
        totalCorrelaciones: 0,
        casosCorrelacion: {
            normal: 0,
            gpsStartLate: 0,
            offsetConst: 0,
            gpsIntermittent: 0,
            geoFilterIssue: 0,
            gpsNoisy: 0
        },
        ratiosVentana: [] as number[],
        ratiosVentanaEnSolape: [] as number[],
        ratiosFinal: [] as number[],
        gapsLeading: [] as number[],
        offsetsAplicados: 0,
        offsetsBloqueados: 0,
        offsetsMedianos: [] as number[],
        eventosDetectados: 0,
        eventosGuardados: 0,
        totalErrores: 0,
        totalWarnings: 0
    };

    todasLasStats.forEach(stats => {
        agregadas.totalSesiones += stats.sesiones.total;
        agregadas.sesionesConEventos += stats.sesiones.conEventos;
        agregadas.sesionesSinEventos += stats.sesiones.sinEventos;
        agregadas.totalCorrelaciones += stats.correlacion.total;
        agregadas.casosCorrelacion.normal += stats.correlacion.casos.normal;
        agregadas.casosCorrelacion.gpsStartLate += stats.correlacion.casos.gpsStartLate;
        agregadas.casosCorrelacion.offsetConst += stats.correlacion.casos.offsetConst;
        agregadas.casosCorrelacion.gpsIntermittent += stats.correlacion.casos.gpsIntermittent;
        agregadas.casosCorrelacion.geoFilterIssue += stats.correlacion.casos.geoFilterIssue;
        agregadas.casosCorrelacion.gpsNoisy += stats.correlacion.casos.gpsNoisy;
        agregadas.ratiosVentana.push(...stats.correlacion.ratios.ventana);
        agregadas.ratiosVentanaEnSolape.push(...stats.correlacion.ratios.ventanaEnSolape);
        agregadas.ratiosFinal.push(...stats.correlacion.ratios.final);
        agregadas.gapsLeading.push(...stats.correlacion.gaps.leading);
        agregadas.offsetsAplicados += stats.correlacion.offsets.aplicados;
        agregadas.offsetsBloqueados += stats.correlacion.offsets.bloqueados;
        agregadas.offsetsMedianos.push(...stats.correlacion.offsets.medianos);
        agregadas.eventosDetectados += stats.eventos.totalDetectados;
        agregadas.eventosGuardados += stats.eventos.totalGuardados;
        agregadas.totalErrores += stats.errores.total;
        agregadas.totalWarnings += stats.warnings.total;
    });

    // Imprimir reporte
    console.log('\n' + '='.repeat(80));
    console.log('📊 REPORTE DE ESTADÍSTICAS - LOGS BACKEND');
    console.log('='.repeat(80) + '\n');

    console.log('📈 SESIONES:');
    console.log(`   Total procesadas: ${agregadas.totalSesiones}`);
    console.log(`   Con eventos: ${agregadas.sesionesConEventos} (${agregadas.totalSesiones > 0 ? ((agregadas.sesionesConEventos / agregadas.totalSesiones) * 100).toFixed(1) : 0}%)`);
    console.log(`   Sin eventos: ${agregadas.sesionesSinEventos} (${agregadas.totalSesiones > 0 ? ((agregadas.sesionesSinEventos / agregadas.totalSesiones) * 100).toFixed(1) : 0}%)\n`);

    console.log('🔗 CORRELACIÓN GPS:');
    console.log(`   Total correlaciones: ${agregadas.totalCorrelaciones}`);
    console.log(`   Casos:`);
    console.log(`     ✅ Normal: ${agregadas.casosCorrelacion.normal}`);
    console.log(`     🟡 GPS empieza tarde: ${agregadas.casosCorrelacion.gpsStartLate}`);
    console.log(`     🟠 Offset constante: ${agregadas.casosCorrelacion.offsetConst}`);
    console.log(`     🔴 GPS intermitente: ${agregadas.casosCorrelacion.gpsIntermittent}`);
    console.log(`     🟡 Problema filtro geográfico: ${agregadas.casosCorrelacion.geoFilterIssue}`);
    console.log(`     🟠 GPS ruidoso: ${agregadas.casosCorrelacion.gpsNoisy}\n`);

    if (agregadas.ratiosVentana.length > 0) {
        const statsRatio = calcularEstadisticas(agregadas.ratiosVentana);
        console.log(`   Ratio Ventana (global):`);
        console.log(`     Media: ${(statsRatio.mean * 100).toFixed(1)}%`);
        console.log(`     Mediana: ${(statsRatio.median * 100).toFixed(1)}%`);
        console.log(`     P25: ${(statsRatio.p25 * 100).toFixed(1)}% | P75: ${(statsRatio.p75 * 100).toFixed(1)}% | P90: ${(statsRatio.p90 * 100).toFixed(1)}%`);
        console.log(`     Rango: ${(statsRatio.min * 100).toFixed(1)}% - ${(statsRatio.max * 100).toFixed(1)}%\n`);
    }

    if (agregadas.ratiosVentanaEnSolape.length > 0) {
        const statsRatioSolape = calcularEstadisticas(agregadas.ratiosVentanaEnSolape);
        console.log(`   Ratio Ventana (en solape):`);
        console.log(`     Media: ${(statsRatioSolape.mean * 100).toFixed(1)}%`);
        console.log(`     Mediana: ${(statsRatioSolape.median * 100).toFixed(1)}%`);
        console.log(`     P25: ${(statsRatioSolape.p25 * 100).toFixed(1)}% | P75: ${(statsRatioSolape.p75 * 100).toFixed(1)}% | P90: ${(statsRatioSolape.p90 * 100).toFixed(1)}%`);
        console.log(`     Rango: ${(statsRatioSolape.min * 100).toFixed(1)}% - ${(statsRatioSolape.max * 100).toFixed(1)}%\n`);
    }

    if (agregadas.gapsLeading.length > 0) {
        const statsGaps = calcularEstadisticas(agregadas.gapsLeading);
        console.log(`   Gaps de arranque (leading gaps):`);
        console.log(`     Media: ${statsGaps.mean.toFixed(1)}s (${(statsGaps.mean / 60).toFixed(1)} min)`);
        console.log(`     Mediana: ${statsGaps.median.toFixed(1)}s (${(statsGaps.median / 60).toFixed(1)} min)`);
        console.log(`     P90: ${statsGaps.p90.toFixed(1)}s (${(statsGaps.p90 / 60).toFixed(1)} min)`);
        console.log(`     Rango: ${statsGaps.min.toFixed(1)}s - ${statsGaps.max.toFixed(1)}s\n`);
    }

    console.log('⚙️ COMPENSACIÓN DE OFFSET:');
    console.log(`   Offsets aplicados: ${agregadas.offsetsAplicados}`);
    console.log(`   Offsets bloqueados (gap de arranque): ${agregadas.offsetsBloqueados}`);
    if (agregadas.offsetsMedianos.length > 0) {
        const statsOffset = calcularEstadisticas(agregadas.offsetsMedianos);
        console.log(`   Offset mediano:`);
        console.log(`     Media: ${statsOffset.mean.toFixed(1)}s`);
        console.log(`     Mediana: ${statsOffset.median.toFixed(1)}s`);
        console.log(`     Rango: ${statsOffset.min.toFixed(1)}s - ${statsOffset.max.toFixed(1)}s\n`);
    }

    console.log('🎯 EVENTOS:');
    console.log(`   Total detectados: ${agregadas.eventosDetectados}`);
    console.log(`   Total guardados: ${agregadas.eventosGuardados}`);
    if (agregadas.eventosDetectados > 0) {
        console.log(`   Tasa de guardado: ${((agregadas.eventosGuardados / agregadas.eventosDetectados) * 100).toFixed(1)}%`);
    }
    if (agregadas.totalSesiones > 0) {
        console.log(`   Promedio por sesión: ${(agregadas.eventosGuardados / agregadas.totalSesiones).toFixed(2)} eventos\n`);
    }

    console.log('⚠️ ERRORES Y WARNINGS:');
    console.log(`   Total errores: ${agregadas.totalErrores}`);
    console.log(`   Total warnings: ${agregadas.totalWarnings}\n`);

    console.log('='.repeat(80));
    console.log('✅ Análisis completado\n');
}

main().catch(console.error);
