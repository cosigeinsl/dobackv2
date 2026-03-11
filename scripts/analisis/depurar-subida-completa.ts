/**
 * 🔍 DEPURACIÓN COMPLETA DE SUBIDA
 * 
 * Analiza:
 * 1. Valores de SI en mediciones de estabilidad
 * 2. Errores de escala detectados
 * 3. Distribución de eventos por severidad
 * 4. Razones de sesiones rechazadas
 * 5. Problemas en el flujo de procesamiento
 */

import { PrismaClient } from '@prisma/client';
import * as path from 'path';
import * as fs from 'fs';

const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

interface SIStats {
    total: number;
    porRango: {
        grave: number;      // SI < 0.20
        moderada: number;   // 0.20 <= SI < 0.35
        leve: number;       // 0.35 <= SI < 0.50
        normal: number;     // SI >= 0.50
    };
    valores: {
        min: number;
        max: number;
        promedio: number;
        mediana: number;
    };
    problemas: {
        negativos: number;
        mayoresUno: number;
        mayoresCien: number;
        nulos: number;
    };
}

interface EventStats {
    total: number;
    porSeveridad: {
        grave: number;
        moderada: number;
        leve: number;
    };
    porSesion: Array<{
        sessionId: string;
        total: number;
        grave: number;
        moderada: number;
        leve: number;
        mediciones: number;
        ratio: number;
    }>;
}

interface ScaleErrorStats {
    total: number;
    sesionesAfectadas: number;
    detalles: Array<{
        sessionId: string;
        mediciones: number;
        avgAz: number;
        diferencia: number;
    }>;
}

async function analizarSIEnMediciones(sessionIds: string[]): Promise<SIStats> {
    logger.info('\n📊 Analizando valores de SI en mediciones de estabilidad...');
    
    const stats: SIStats = {
        total: 0,
        porRango: {
            grave: 0,
            moderada: 0,
            leve: 0,
            normal: 0
        },
        valores: {
            min: Infinity,
            max: -Infinity,
            promedio: 0,
            mediana: 0
        },
        problemas: {
            negativos: 0,
            mayoresUno: 0,
            mayoresCien: 0,
            nulos: 0
        }
    };

    const todosLosSI: number[] = [];

    for (const sessionId of sessionIds) {
        const mediciones = await prisma.stabilityMeasurement.findMany({
            where: { sessionId },
            select: { si: true }
        });

        for (const m of mediciones) {
            if (m.si === null || m.si === undefined) {
                stats.problemas.nulos++;
                continue;
            }

            const si = Number(m.si);
            stats.total++;

            // Detectar problemas
            if (si < 0) {
                stats.problemas.negativos++;
            } else if (si > 1 && si <= 100) {
                stats.problemas.mayoresUno++;
            } else if (si > 100) {
                stats.problemas.mayoresCien++;
            }

            // Clasificar por rango
            if (si < 0.20) {
                stats.porRango.grave++;
            } else if (si < 0.35) {
                stats.porRango.moderada++;
            } else if (si < 0.50) {
                stats.porRango.leve++;
            } else {
                stats.porRango.normal++;
            }

            // Acumular para estadísticas
            todosLosSI.push(si);
            stats.valores.min = Math.min(stats.valores.min, si);
            stats.valores.max = Math.max(stats.valores.max, si);
        }
    }

    // Calcular estadísticas
    if (todosLosSI.length > 0) {
        todosLosSI.sort((a, b) => a - b);
        stats.valores.promedio = todosLosSI.reduce((a, b) => a + b, 0) / todosLosSI.length;
        stats.valores.mediana = todosLosSI[Math.floor(todosLosSI.length / 2)];
    }

    return stats;
}

async function analizarEventos(sessionIds: string[]): Promise<EventStats> {
    logger.info('\n📊 Analizando eventos de estabilidad generados...');
    
    const eventos = await prisma.stability_events.findMany({
        where: { session_id: { in: sessionIds } },
        select: {
            session_id: true,
            severity: true
        }
    });

    const stats: EventStats = {
        total: eventos.length,
        porSeveridad: {
            grave: 0,
            moderada: 0,
            leve: 0
        },
        porSesion: []
    };

    // Contar por severidad
    for (const e of eventos) {
        const severity = (e.severity || '').toString().toUpperCase();
        if (severity === 'GRAVE' || severity === 'G') {
            stats.porSeveridad.grave++;
        } else if (severity === 'MODERADA' || severity === 'M') {
            stats.porSeveridad.moderada++;
        } else {
            stats.porSeveridad.leve++;
        }
    }

    // Agrupar por sesión
    const eventosPorSesion = new Map<string, typeof eventos>();
    for (const e of eventos) {
        if (!eventosPorSesion.has(e.session_id)) {
            eventosPorSesion.set(e.session_id, []);
        }
        eventosPorSesion.get(e.session_id)!.push(e);
    }

    for (const [sessionId, eventosSesion] of eventosPorSesion.entries()) {
        const mediciones = await prisma.stabilityMeasurement.count({
            where: { sessionId }
        });

        const porSeveridad = {
            grave: eventosSesion.filter(e => (e.severity || '').toString().toUpperCase() === 'GRAVE' || (e.severity || '').toString().toUpperCase() === 'G').length,
            moderada: eventosSesion.filter(e => (e.severity || '').toString().toUpperCase() === 'MODERADA' || (e.severity || '').toString().toUpperCase() === 'M').length,
            leve: eventosSesion.filter(e => {
                const s = (e.severity || '').toString().toUpperCase();
                return s !== 'GRAVE' && s !== 'G' && s !== 'MODERADA' && s !== 'M';
            }).length
        };

        stats.porSesion.push({
            sessionId,
            total: eventosSesion.length,
            ...porSeveridad,
            mediciones,
            ratio: mediciones > 0 ? (eventosSesion.length / mediciones) * 100 : 0
        });
    }

    return stats;
}

async function analizarErroresEscala(sessionIds: string[]): Promise<ScaleErrorStats> {
    logger.info('\n📊 Analizando posibles errores de escala...');
    
    const stats: ScaleErrorStats = {
        total: 0,
        sesionesAfectadas: 0,
        detalles: []
    };

    for (const sessionId of sessionIds) {
        const mediciones = await prisma.stabilityMeasurement.findMany({
            where: { sessionId },
            select: { az: true }
        });

        if (mediciones.length === 0) continue;

        // Calcular promedio de az
        const avgAz = mediciones.reduce((sum, m) => sum + (m.az || 0), 0) / mediciones.length;
        const diferencia = Math.abs(avgAz - 9.81);

        // Si la diferencia es > 3.0 m/s², es un posible error de escala
        if (diferencia > 3.0) {
            stats.total++;
            stats.sesionesAfectadas++;
            stats.detalles.push({
                sessionId,
                mediciones: mediciones.length,
                avgAz: avgAz,
                diferencia: diferencia
            });
        }
    }

    return stats;
}

async function analizarSesionesRechazadas() {
    logger.info('\n📊 Analizando sesiones rechazadas...');
    
    // Buscar en logs recientes
    const logPath = path.join(process.cwd(), 'logs');
    const logs = fs.readdirSync(logPath)
        .filter(f => f.startsWith('backend_') && f.endsWith('.log'))
        .sort()
        .reverse()
        .slice(0, 3);

    const rechazadas: Array<{ razon: string; detalles: string }> = [];

    for (const logFile of logs) {
        const content = fs.readFileSync(path.join(logPath, logFile), 'utf-8');
        const lines = content.split('\n');

        for (const line of lines) {
            const cleanLine = line.replace(/\x1b\[[0-9;]*m/g, '');
            
            if (cleanLine.includes('rechazada') || cleanLine.includes('RECHAZADA') || cleanLine.includes('inválida')) {
                rechazadas.push({
                    razon: cleanLine.substring(0, 200),
                    detalles: cleanLine
                });
            }
        }
    }

    return rechazadas;
}

async function main() {
    logger.info('='.repeat(80));
    logger.info('🔍 DEPURACIÓN COMPLETA DE SUBIDA');
    logger.info('='.repeat(80));

    try {
        // 1. Obtener sesiones recientes
        const sesiones = await prisma.session.findMany({
            where: {
                createdAt: {
                    gte: new Date(Date.now() - 24 * 60 * 60 * 1000) // Últimas 24 horas
                }
            },
            select: { id: true },
            orderBy: { createdAt: 'desc' },
            take: 10
        });

        const sessionIds = sesiones.map(s => s.id);
        logger.info(`\n📋 Analizando ${sessionIds.length} sesiones recientes...`);

        // 2. Analizar SI en mediciones
        const siStats = await analizarSIEnMediciones(sessionIds);
        
        logger.info('\n📊 ESTADÍSTICAS DE SI:');
        logger.info('─'.repeat(80));
        logger.info(`Total de mediciones: ${siStats.total.toLocaleString()}`);
        logger.info(`\nDistribución por rango:`);
        logger.info(`  🔴 GRAVE (SI < 0.20): ${siStats.porRango.grave.toLocaleString()} (${((siStats.porRango.grave / siStats.total) * 100).toFixed(2)}%)`);
        logger.info(`  🟠 MODERADA (0.20 ≤ SI < 0.35): ${siStats.porRango.moderada.toLocaleString()} (${((siStats.porRango.moderada / siStats.total) * 100).toFixed(2)}%)`);
        logger.info(`  🟡 LEVE (0.35 ≤ SI < 0.50): ${siStats.porRango.leve.toLocaleString()} (${((siStats.porRango.leve / siStats.total) * 100).toFixed(2)}%)`);
        logger.info(`  🟢 NORMAL (SI ≥ 0.50): ${siStats.porRango.normal.toLocaleString()} (${((siStats.porRango.normal / siStats.total) * 100).toFixed(2)}%)`);
        logger.info(`\nValores:`);
        logger.info(`  Mínimo: ${siStats.valores.min.toFixed(4)}`);
        logger.info(`  Máximo: ${siStats.valores.max.toFixed(4)}`);
        logger.info(`  Promedio: ${siStats.valores.promedio.toFixed(4)}`);
        logger.info(`  Mediana: ${siStats.valores.mediana.toFixed(4)}`);
        logger.info(`\nProblemas detectados:`);
        logger.info(`  SI negativos: ${siStats.problemas.negativos}`);
        logger.info(`  SI > 1 (posible porcentaje): ${siStats.problemas.mayoresUno}`);
        logger.info(`  SI > 100 (error grave): ${siStats.problemas.mayoresCien}`);
        logger.info(`  SI nulos: ${siStats.problemas.nulos}`);

        // 3. Analizar eventos generados
        const eventStats = await analizarEventos(sessionIds);
        
        logger.info('\n📊 ESTADÍSTICAS DE EVENTOS:');
        logger.info('─'.repeat(80));
        logger.info(`Total de eventos: ${eventStats.total.toLocaleString()}`);
        logger.info(`\nPor severidad:`);
        logger.info(`  🔴 GRAVE: ${eventStats.porSeveridad.grave.toLocaleString()}`);
        logger.info(`  🟠 MODERADA: ${eventStats.porSeveridad.moderada.toLocaleString()}`);
        logger.info(`  🟡 LEVE: ${eventStats.porSeveridad.leve.toLocaleString()}`);
        logger.info(`\nPor sesión:`);
        for (const sesion of eventStats.porSesion) {
            logger.info(`  Sesión ${sesion.sessionId.substring(0, 8)}...:`);
            logger.info(`    Total: ${sesion.total} eventos`);
            logger.info(`    GRAVE: ${sesion.grave}, MODERADA: ${sesion.moderada}, LEVE: ${sesion.leve}`);
            logger.info(`    Mediciones: ${sesion.mediciones.toLocaleString()}`);
            logger.info(`    Ratio: ${sesion.ratio.toFixed(2)}% (eventos/mediciones)`);
        }

        // 4. Analizar errores de escala
        const scaleStats = await analizarErroresEscala(sessionIds);
        
        logger.info('\n📊 ERRORES DE ESCALA:');
        logger.info('─'.repeat(80));
        logger.info(`Total de sesiones con posible error: ${scaleStats.sesionesAfectadas}`);
        if (scaleStats.detalles.length > 0) {
            logger.info(`\nDetalles:`);
            for (const detalle of scaleStats.detalles) {
                logger.info(`  Sesión ${detalle.sessionId.substring(0, 8)}...:`);
                logger.info(`    az promedio: ${detalle.avgAz.toFixed(3)} m/s² (esperado: 9.81 m/s²)`);
                logger.info(`    Diferencia: ${detalle.diferencia.toFixed(3)} m/s²`);
                logger.info(`    Mediciones: ${detalle.mediciones.toLocaleString()}`);
            }
        }

        // 5. Analizar sesiones rechazadas
        const rechazadas = await analizarSesionesRechazadas();
        
        logger.info('\n📊 SESIONES RECHAZADAS:');
        logger.info('─'.repeat(80));
        logger.info(`Total encontradas en logs: ${rechazadas.length}`);
        if (rechazadas.length > 0) {
            logger.info(`\nÚltimas 10 razones:`);
            rechazadas.slice(0, 10).forEach((r, idx) => {
                logger.info(`  ${idx + 1}. ${r.razon}`);
            });
        }

        // 6. Resumen y recomendaciones
        logger.info('\n' + '='.repeat(80));
        logger.info('💡 RECOMENDACIONES:');
        logger.info('='.repeat(80));
        
        if (siStats.problemas.mayoresUno > 0 || siStats.problemas.mayoresCien > 0) {
            logger.info('⚠️ PROBLEMA: Valores de SI > 1 detectados');
            logger.info('   → Revisar normalización de SI en el parser');
            logger.info('   → Verificar que validateAndNormalizeSI() esté funcionando correctamente');
        }

        if (eventStats.porSesion.some(s => s.ratio > 5)) {
            logger.info('⚠️ PROBLEMA: Ratio de eventos muy alto (>5%)');
            logger.info('   → Revisar umbrales de detección (actualmente SI < 0.50)');
            logger.info('   → Considerar aumentar umbral o agregar filtros adicionales');
        }

        if (scaleStats.sesionesAfectadas > 0) {
            logger.info('⚠️ PROBLEMA: Errores de escala detectados');
            logger.info('   → Revisar conversión de mg a m/s² en RobustStabilityParser');
            logger.info('   → Verificar que SCALE_FACTOR = 100 esté correcto');
        }

        if (siStats.porRango.normal < siStats.total * 0.5) {
            logger.info('⚠️ PROBLEMA: Menos del 50% de mediciones tienen SI normal (≥0.50)');
            logger.info('   → Esto explicaría por qué hay tantos eventos');
            logger.info('   → Revisar si los valores de SI están correctamente normalizados');
        }

        logger.info('\n' + '='.repeat(80));

    } catch (error: any) {
        logger.error('❌ Error en análisis:', error);
    } finally {
        await prisma.$disconnect();
    }
}

main();
