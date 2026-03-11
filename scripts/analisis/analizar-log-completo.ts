/**
 * 📊 ANALIZADOR COMPLETO DE LOGS
 *
 * Analiza un archivo de log completo y genera un resumen estructurado
 */

import * as fs from 'fs';
import * as path from 'path';

const { logger } = require('../utils/logger');

interface LogAnalysis {
    totalLines: number;
    errors: Array<{ line: number; message: string }>;
    warnings: Array<{ line: number; message: string }>;
    info: {
        sessions: number;
        violations: number;
        geofenceEvents: number;
        processingTimes: number[];
    };
    patterns: {
        gpsJumps: number;
        parseErrors: number;
        prismaErrors: number;
        databaseErrors: number;
    };
    summary: {
        startTime?: string;
        endTime?: string;
        duration?: string;
        filesProcessed: number;
        sessionsCreated: number;
        sessionsRejected: number;
    };
}

function analyzeLog(logPath: string): LogAnalysis {
    const content = fs.readFileSync(logPath, 'utf-8');
    const lines = content.split('\n');
    
    const analysis: LogAnalysis = {
        totalLines: lines.length,
        errors: [],
        warnings: [],
        info: {
            sessions: 0,
            violations: 0,
            geofenceEvents: 0,
            processingTimes: []
        },
        patterns: {
            gpsJumps: 0,
            parseErrors: 0,
            prismaErrors: 0,
            databaseErrors: 0
        },
        summary: {
            filesProcessed: 0,
            sessionsCreated: 0,
            sessionsRejected: 0
        }
    };

    // Patrones de búsqueda (ignorar códigos ANSI)
    const errorPatterns = [
        /\[31m.*error|error|ERROR|Error/i,
        /prisma:error/,
        /exception|Exception|EXCEPTION/i,
        /fail|FAIL|Fail/i
    ];

    const warningPatterns = [
        /\[33m.*warn|warn|WARN|⚠️/i,
        /Salto GPS detectado/,
        /TomTom deshabilitado/
    ];

    const infoPatterns = {
        sessionCreated: /Sesión.*creada:|sesión.*creada/,
        violations: /violaciones de velocidad guardadas/,
        geofenceEvents: /eventos de geocerca|Geocercas OK/,
        processingTime: /completado en (\d+)ms/,
        filesProcessed: /Archivos procesados: (\d+)/,
        sessionsCreated: /Sesiones creadas: (\d+)/,
        sessionsRejected: /Sesiones rechazadas: (\d+)/
    };

    // Analizar cada línea
    lines.forEach((line, index) => {
        const lineNum = index + 1;
        // Limpiar códigos ANSI
        const cleanLine = line.replace(/\x1b\[[0-9;]*m/g, '');

        // Errores
        if (errorPatterns.some(pattern => pattern.test(cleanLine))) {
            if (cleanLine.includes('prisma:error')) {
                analysis.patterns.prismaErrors++;
            }
            if (cleanLine.includes('parse error') || cleanLine.includes('invalid geometry')) {
                analysis.patterns.parseErrors++;
            }
            if (cleanLine.includes('database') || cleanLine.includes('Database')) {
                analysis.patterns.databaseErrors++;
            }
            
            // Extraer mensaje de error
            const errorMatch = cleanLine.match(/error[^:]*:\s*(.+)/i) || 
                              cleanLine.match(/prisma:error\s*(.+)/i) ||
                              cleanLine.match(/(.+)/);
            if (errorMatch) {
                analysis.errors.push({
                    line: lineNum,
                    message: errorMatch[1]?.substring(0, 200) || cleanLine.substring(0, 200)
                });
            }
        }

        // Warnings
        if (warningPatterns.some(pattern => pattern.test(cleanLine))) {
            if (cleanLine.includes('Salto GPS detectado')) {
                analysis.patterns.gpsJumps++;
            }
            
            const warningMatch = cleanLine.match(/warn[^:]*:\s*(.+)/i) || 
                               cleanLine.match(/(.+)/);
            if (warningMatch) {
                analysis.warnings.push({
                    line: lineNum,
                    message: warningMatch[1]?.substring(0, 200) || cleanLine.substring(0, 200)
                });
            }
        }

        // Info patterns
        if (infoPatterns.sessionCreated.test(cleanLine)) {
            analysis.info.sessions++;
        }

        const violationsMatch = cleanLine.match(/(\d+)\s+violaciones de velocidad guardadas/);
        if (violationsMatch) {
            analysis.info.violations += parseInt(violationsMatch[1]);
        }

        if (infoPatterns.geofenceEvents.test(cleanLine)) {
            const eventMatch = cleanLine.match(/(\d+)\s+eventos/);
            if (eventMatch) {
                analysis.info.geofenceEvents += parseInt(eventMatch[1]);
            }
        }

        const timeMatch = cleanLine.match(/completado en (\d+)ms/);
        if (timeMatch) {
            analysis.info.processingTimes.push(parseInt(timeMatch[1]));
        }

        const filesMatch = cleanLine.match(/Archivos procesados: (\d+)/);
        if (filesMatch) {
            analysis.summary.filesProcessed = parseInt(filesMatch[1]);
        }

        const sessionsCreatedMatch = cleanLine.match(/Sesiones creadas: (\d+)/);
        if (sessionsCreatedMatch) {
            analysis.summary.sessionsCreated = parseInt(sessionsCreatedMatch[1]);
        }

        const sessionsRejectedMatch = cleanLine.match(/Sesiones rechazadas: (\d+)/);
        if (sessionsRejectedMatch) {
            analysis.summary.sessionsRejected = parseInt(sessionsRejectedMatch[1]);
        }
    });

    return analysis;
}

function printAnalysis(analysis: LogAnalysis, logPath: string) {
    logger.info('\n' + '='.repeat(80));
    logger.info('📊 ANÁLISIS COMPLETO DEL LOG');
    logger.info('='.repeat(80));
    logger.info(`\n📁 Archivo: ${path.basename(logPath)}`);
    logger.info(`📏 Total de líneas: ${analysis.totalLines.toLocaleString()}\n`);

    // Resumen general
    logger.info('📋 RESUMEN GENERAL:');
    logger.info('─'.repeat(80));
    logger.info(`   Archivos procesados: ${analysis.summary.filesProcessed}`);
    logger.info(`   Sesiones creadas: ${analysis.summary.sessionsCreated}`);
    logger.info(`   Sesiones rechazadas: ${analysis.summary.sessionsRejected}`);
    logger.info(`   Sesiones detectadas: ${analysis.info.sessions}`);
    logger.info(`   Violaciones de velocidad: ${analysis.info.violations}`);
    logger.info(`   Eventos de geocerca: ${analysis.info.geofenceEvents}`);

    if (analysis.info.processingTimes.length > 0) {
        const avgTime = analysis.info.processingTimes.reduce((a, b) => a + b, 0) / analysis.info.processingTimes.length;
        const maxTime = Math.max(...analysis.info.processingTimes);
        const minTime = Math.min(...analysis.info.processingTimes);
        logger.info(`   Tiempo promedio de procesamiento: ${avgTime.toFixed(0)}ms`);
        logger.info(`   Tiempo máximo: ${maxTime}ms`);
        logger.info(`   Tiempo mínimo: ${minTime}ms`);
    }

    // Patrones detectados
    logger.info('\n🔍 PATRONES DETECTADOS:');
    logger.info('─'.repeat(80));
    logger.info(`   Saltos GPS detectados: ${analysis.patterns.gpsJumps.toLocaleString()}`);
    logger.info(`   Errores de Prisma: ${analysis.patterns.prismaErrors}`);
    logger.info(`   Errores de parsing: ${analysis.patterns.parseErrors}`);
    logger.info(`   Errores de base de datos: ${analysis.patterns.databaseErrors}`);

    // Errores
    if (analysis.errors.length > 0) {
        logger.info(`\n❌ ERRORES ENCONTRADOS (${analysis.errors.length}):`);
        logger.info('─'.repeat(80));
        analysis.errors.slice(0, 20).forEach((error, idx) => {
            logger.info(`   ${idx + 1}. Línea ${error.line}: ${error.message}`);
        });
        if (analysis.errors.length > 20) {
            logger.info(`   ... y ${analysis.errors.length - 20} errores más`);
        }
    } else {
        logger.info('\n✅ No se encontraron errores críticos');
    }

    // Warnings más importantes
    if (analysis.warnings.length > 0) {
        logger.info(`\n⚠️  WARNINGS ENCONTRADOS (${analysis.warnings.length}):`);
        logger.info('─'.repeat(80));

        // Agrupar warnings por tipo
        const warningTypes: Record<string, number> = {};
        analysis.warnings.forEach(w => {
            const type = w.message.match(/\[([^\]]+)\]/)?.[1] || 'Otros';
            warningTypes[type] = (warningTypes[type] || 0) + 1;
        });

        Object.entries(warningTypes)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
            .forEach(([type, count]) => {
                logger.info(`   ${type}: ${count.toLocaleString()}`);
            });
    }

    logger.info('\n' + '='.repeat(80) + '\n');
}

// Ejecutar análisis
// Obtener el nombre del archivo desde argumentos de línea de comandos o usar el predeterminado
const logFileName = process.argv[2] || 'backend_20260116_145240.log';
const logPath = path.join(process.cwd(), `logs/${logFileName}`);

if (!fs.existsSync(logPath)) {
    logger.error(`❌ Archivo de log no encontrado: ${logPath}`);
    process.exit(1);
}

const analysis = analyzeLog(logPath);
printAnalysis(analysis, logPath);
