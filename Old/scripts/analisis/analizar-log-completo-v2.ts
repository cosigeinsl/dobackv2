/**
 * 📊 ANALIZADOR COMPLETO DE LOGS V2
 * 
 * Analiza un archivo de log completo (incluso muy grandes) usando streaming
 * Extrae todas las métricas: errores, warnings, sesiones, saltos GPS, etc.
 */

import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';

const { logger } = require('../utils/logger');

interface LogAnalysis {
    totalLines: number;
    errors: Array<{ line: number; message: string; type: string }>;
    warnings: Array<{ line: number; message: string; category: string }>;
    info: {
        sessions: number;
        sessionsCreated: number;
        sessionsRejected: number;
        sessionsOmitted: number;
        violations: number;
        geofenceEvents: number;
        processingTimes: number[];
        eventosGenerados: number;
    };
    patterns: {
        gpsJumps: number;
        gpsJumpsBySize: { small: number; medium: number; large: number };
        parseErrors: number;
        prismaErrors: number;
        databaseErrors: number;
        stackOverflow: number;
        sessionStatusErrors: number;
        timeoutErrors: number;
    };
    summary: {
        startTime?: string;
        endTime?: string;
        duration?: string;
        filesProcessed: number;
        gruposCompletados: number;
        gruposFallidos: number;
    };
    rejectedSessions: Array<{ reason: string; count: number }>;
    omittedSessions: Array<{ reason: string; count: number }>;
}

async function analyzeLogStreaming(logPath: string): Promise<LogAnalysis> {
    const fileStream = fs.createReadStream(logPath);
    const rl = readline.createInterface({
        input: fileStream,
        crlfDelay: Infinity
    });

    const analysis: LogAnalysis = {
        totalLines: 0,
        errors: [],
        warnings: [],
        info: {
            sessions: 0,
            sessionsCreated: 0,
            sessionsRejected: 0,
            sessionsOmitted: 0,
            violations: 0,
            geofenceEvents: 0,
            processingTimes: [],
            eventosGenerados: 0
        },
        patterns: {
            gpsJumps: 0,
            gpsJumpsBySize: { small: 0, medium: 0, large: 0 },
            parseErrors: 0,
            prismaErrors: 0,
            databaseErrors: 0,
            stackOverflow: 0,
            sessionStatusErrors: 0,
            timeoutErrors: 0
        },
        summary: {
            filesProcessed: 0,
            gruposCompletados: 0,
            gruposFallidos: 0
        },
        rejectedSessions: [],
        omittedSessions: []
    };

    const rejectedReasons = new Map<string, number>();
    const omittedReasons = new Map<string, number>();

    // Patrones de búsqueda
    const errorPatterns = {
        prisma: /prisma:error|Invalid.*Prisma|Prisma.*error/i,
        stackOverflow: /Maximum call stack|stack size exceeded|RangeError/i,
        sessionStatus: /Invalid value for argument.*status|SessionStatus/i,
        timeout: /timeout|Timeout|TIMEOUT|tiempo.*excedido/i,
        parse: /parse.*error|invalid geometry|parsing.*failed/i,
        database: /database.*error|Database.*error|SQL.*error/i,
        general: /\[31m.*error|error:|ERROR|Error/i
    };

    const warningPatterns = {
        gpsJump: /Salto GPS detectado/i,
        sessionRejected: /FILTRO AUTOMÁTICO.*RECHAZADA|Sesión.*rechazada/i,
        sessionOmitted: /Sesión.*ya existe|omit|skip|duplicate/i,
        tomtom: /TomTom deshabilitado/i,
        general: /\[33m.*warn|warn:|WARN|⚠️/i
    };

    let lineNum = 0;
    let lastProgress = 0;

    for await (const line of rl) {
        lineNum++;
        analysis.totalLines++;

        // Mostrar progreso cada 100k líneas
        if (lineNum % 100000 === 0) {
            const progress = ((lineNum / 2995657) * 100).toFixed(1);
            logger.error(`\r📊 Procesando... ${progress}% (${lineNum.toLocaleString()} líneas)`, { end: '' });
            lastProgress = lineNum;
        }

        // Limpiar códigos ANSI
        const cleanLine = line.replace(/\x1b\[[0-9;]*m/g, '');

        // Detectar errores
        if (errorPatterns.stackOverflow.test(cleanLine)) {
            analysis.patterns.stackOverflow++;
            analysis.errors.push({
                line: lineNum,
                message: cleanLine.substring(0, 200),
                type: 'STACK_OVERFLOW'
            });
        } else if (errorPatterns.sessionStatus.test(cleanLine)) {
            analysis.patterns.sessionStatusErrors++;
            analysis.errors.push({
                line: lineNum,
                message: cleanLine.substring(0, 200),
                type: 'SESSION_STATUS'
            });
        } else if (errorPatterns.prisma.test(cleanLine)) {
            analysis.patterns.prismaErrors++;
            analysis.errors.push({
                line: lineNum,
                message: cleanLine.substring(0, 200),
                type: 'PRISMA'
            });
        } else if (errorPatterns.timeout.test(cleanLine)) {
            analysis.patterns.timeoutErrors++;
            analysis.errors.push({
                line: lineNum,
                message: cleanLine.substring(0, 200),
                type: 'TIMEOUT'
            });
        } else if (errorPatterns.parse.test(cleanLine)) {
            analysis.patterns.parseErrors++;
            analysis.errors.push({
                line: lineNum,
                message: cleanLine.substring(0, 200),
                type: 'PARSE'
            });
        } else if (errorPatterns.database.test(cleanLine)) {
            analysis.patterns.databaseErrors++;
            analysis.errors.push({
                line: lineNum,
                message: cleanLine.substring(0, 200),
                type: 'DATABASE'
            });
        } else if (errorPatterns.general.test(cleanLine)) {
            analysis.errors.push({
                line: lineNum,
                message: cleanLine.substring(0, 200),
                type: 'GENERAL'
            });
        }

        // Detectar warnings
        if (warningPatterns.gpsJump.test(cleanLine)) {
            analysis.patterns.gpsJumps++;
            
            // Categorizar saltos GPS por tamaño
            const jumpMatch = cleanLine.match(/(\d+(?:\.\d+)?)m/);
            if (jumpMatch) {
                const distance = parseFloat(jumpMatch[1]);
                if (distance < 100) {
                    analysis.patterns.gpsJumpsBySize.small++;
                } else if (distance < 1000) {
                    analysis.patterns.gpsJumpsBySize.medium++;
                } else {
                    analysis.patterns.gpsJumpsBySize.large++;
                }
            }

            analysis.warnings.push({
                line: lineNum,
                message: cleanLine.substring(0, 200),
                category: 'GPS_JUMP'
            });
        } else if (warningPatterns.sessionRejected.test(cleanLine)) {
            // Extraer razón de rechazo
            let reason = 'Desconocida';
            if (cleanLine.includes('Distancia recorrida < 500m')) {
                reason = 'Distancia < 500m';
            } else if (cleanLine.includes('Sin archivo GPS')) {
                reason = 'Sin GPS';
            } else if (cleanLine.includes('Duración insuficiente')) {
                reason = 'Duración insuficiente';
            } else if (cleanLine.includes('Falta archivo ESTABILIDAD')) {
                reason = 'Falta ESTABILIDAD';
            }

            rejectedReasons.set(reason, (rejectedReasons.get(reason) || 0) + 1);
            analysis.info.sessionsRejected++;

            analysis.warnings.push({
                line: lineNum,
                message: cleanLine.substring(0, 200),
                category: 'SESSION_REJECTED'
            });
        } else if (warningPatterns.sessionOmitted.test(cleanLine)) {
            let reason = 'Ya existe';
            if (cleanLine.includes('omit')) {
                reason = 'Omitida';
            } else if (cleanLine.includes('skip')) {
                reason = 'Saltada';
            }

            omittedReasons.set(reason, (omittedReasons.get(reason) || 0) + 1);
            analysis.info.sessionsOmitted++;

            analysis.warnings.push({
                line: lineNum,
                message: cleanLine.substring(0, 200),
                category: 'SESSION_OMITTED'
            });
        } else if (warningPatterns.general.test(cleanLine)) {
            analysis.warnings.push({
                line: lineNum,
                message: cleanLine.substring(0, 200),
                category: 'GENERAL'
            });
        }

        // Detectar información
        if (/Sesión.*creada|sesión.*creada/i.test(cleanLine)) {
            analysis.info.sessions++;
            if (/✅.*Sesión.*creada/i.test(cleanLine)) {
                analysis.info.sessionsCreated++;
            }
        }

        // Violaciones de velocidad
        const violationsMatch = cleanLine.match(/(\d+)\s+violaciones de velocidad guardadas/);
        if (violationsMatch) {
            analysis.info.violations += parseInt(violationsMatch[1]);
        }

        // Eventos de geocerca
        const geofenceMatch = cleanLine.match(/(\d+)\s+eventos de geocerca|Geocercas OK.*(\d+)/);
        if (geofenceMatch) {
            analysis.info.geofenceEvents += parseInt(geofenceMatch[1] || geofenceMatch[2] || '0');
        }

        // Eventos generados
        const eventosMatch = cleanLine.match(/Guardados\s+(\d+)\s+eventos|Total detectados:\s+(\d+)/);
        if (eventosMatch) {
            analysis.info.eventosGenerados += parseInt(eventosMatch[1] || eventosMatch[2] || '0');
        }

        // Tiempos de procesamiento
        const timeMatch = cleanLine.match(/completado en (\d+)ms/);
        if (timeMatch) {
            analysis.info.processingTimes.push(parseInt(timeMatch[1]));
        }

        // Resumen general
        const filesMatch = cleanLine.match(/Archivos procesados:\s+(\d+)/);
        if (filesMatch) {
            analysis.summary.filesProcessed = parseInt(filesMatch[1]);
        }

        const sessionsCreatedMatch = cleanLine.match(/Sesiones creadas:\s+(\d+)/);
        if (sessionsCreatedMatch) {
            analysis.info.sessionsCreated = parseInt(sessionsCreatedMatch[1]);
        }

        const sessionsRejectedMatch = cleanLine.match(/Sesiones rechazadas:\s+(\d+)/);
        if (sessionsRejectedMatch) {
            analysis.info.sessionsRejected = parseInt(sessionsRejectedMatch[1]);
        }

        // Grupos completados
        if (/Grupo completado/i.test(cleanLine)) {
            analysis.summary.gruposCompletados++;
        }

        if (/Grupo fallido/i.test(cleanLine)) {
            analysis.summary.gruposFallidos++;
        }
    }

    logger.error('\r✅ Análisis completado' + ' '.repeat(50));

    // Convertir Maps a Arrays
    analysis.rejectedSessions = Array.from(rejectedReasons.entries()).map(([reason, count]) => ({
        reason,
        count
    }));

    analysis.omittedSessions = Array.from(omittedReasons.entries()).map(([reason, count]) => ({
        reason,
        count
    }));

    return analysis;
}

function printAnalysis(analysis: LogAnalysis, logPath: string) {
    logger.info('\n' + '='.repeat(80));
    logger.info('📊 ANÁLISIS COMPLETO DEL LOG V2');
    logger.info('='.repeat(80));
    logger.info(`\n📁 Archivo: ${path.basename(logPath)}`);
    logger.info(`📏 Total de líneas: ${analysis.totalLines.toLocaleString()}\n`);

    // Resumen general
    logger.info('📋 RESUMEN GENERAL:');
    logger.info('─'.repeat(80));
    logger.info(`   Archivos procesados: ${analysis.summary.filesProcessed}`);
    logger.info(`   Sesiones creadas: ${analysis.info.sessionsCreated}`);
    logger.info(`   Sesiones rechazadas: ${analysis.info.sessionsRejected}`);
    logger.info(`   Sesiones omitidas (duplicados): ${analysis.info.sessionsOmitted}`);
    logger.info(`   Grupos completados: ${analysis.summary.gruposCompletados}`);
    logger.info(`   Grupos fallidos: ${analysis.summary.gruposFallidos}`);
    logger.info(`   Eventos generados: ${analysis.info.eventosGenerados.toLocaleString()}`);
    logger.info(`   Violaciones de velocidad: ${analysis.info.violations}`);
    logger.info(`   Eventos de geocerca: ${analysis.info.geofenceEvents}`);
    
    if (analysis.info.processingTimes.length > 0) {
        const avgTime = analysis.info.processingTimes.reduce((a, b) => a + b, 0) / analysis.info.processingTimes.length;
        const maxTime = Math.max(...analysis.info.processingTimes);
        const minTime = Math.min(...analysis.info.processingTimes);
        logger.info(`   Tiempo promedio de procesamiento: ${avgTime.toFixed(0)}ms`);
        logger.info(`   Tiempo máximo: ${maxTime.toLocaleString()}ms`);
        logger.info(`   Tiempo mínimo: ${minTime}ms`);
    }

    // Patrones detectados
    logger.info('\n🔍 PATRONES DETECTADOS:');
    logger.info('─'.repeat(80));
    logger.info(`   Saltos GPS totales: ${analysis.patterns.gpsJumps.toLocaleString()}`);
    logger.info(`     - Pequeños (<100m): ${analysis.patterns.gpsJumpsBySize.small.toLocaleString()}`);
    logger.info(`     - Medianos (100-1000m): ${analysis.patterns.gpsJumpsBySize.medium.toLocaleString()}`);
    logger.info(`     - Grandes (>1000m): ${analysis.patterns.gpsJumpsBySize.large.toLocaleString()}`);
    logger.info(`   Errores de Prisma: ${analysis.patterns.prismaErrors}`);
    logger.info(`   Errores de Stack Overflow: ${analysis.patterns.stackOverflow}`);
    logger.info(`   Errores de SessionStatus: ${analysis.patterns.sessionStatusErrors}`);
    logger.info(`   Errores de Timeout: ${analysis.patterns.timeoutErrors}`);
    logger.info(`   Errores de parsing: ${analysis.patterns.parseErrors}`);
    logger.info(`   Errores de base de datos: ${analysis.patterns.databaseErrors}`);

    // Sesiones rechazadas por razón
    if (analysis.rejectedSessions.length > 0) {
        logger.info('\n🚫 SESIONES RECHAZADAS POR RAZÓN:');
        logger.info('─'.repeat(80));
        analysis.rejectedSessions
            .sort((a, b) => b.count - a.count)
            .forEach(({ reason, count }) => {
                logger.info(`   ${reason}: ${count}`);
            });
    }

    // Sesiones omitidas por razón
    if (analysis.omittedSessions.length > 0) {
        logger.info('\n⏭️  SESIONES OMITIDAS POR RAZÓN:');
        logger.info('─'.repeat(80));
        analysis.omittedSessions
            .sort((a, b) => b.count - a.count)
            .forEach(({ reason, count }) => {
                logger.info(`   ${reason}: ${count}`);
            });
    }

    // Errores críticos
    if (analysis.errors.length > 0) {
        logger.info(`\n❌ ERRORES ENCONTRADOS (${analysis.errors.length}):`);
        logger.info('─'.repeat(80));
        
        // Agrupar por tipo
        const errorsByType = new Map<string, number>();
        analysis.errors.forEach(e => {
            errorsByType.set(e.type, (errorsByType.get(e.type) || 0) + 1);
        });

        logger.info('   Por tipo:');
        Array.from(errorsByType.entries())
            .sort((a, b) => b[1] - a[1])
            .forEach(([type, count]) => {
                logger.info(`     ${type}: ${count}`);
            });

        logger.info('\n   Primeros 10 errores:');
        analysis.errors.slice(0, 10).forEach((error, idx) => {
            logger.info(`   ${idx + 1}. Línea ${error.line} [${error.type}]: ${error.message.substring(0, 100)}...`);
        });
        if (analysis.errors.length > 10) {
            logger.info(`   ... y ${analysis.errors.length - 10} errores más`);
        }
    } else {
        logger.info('\n✅ No se encontraron errores críticos');
    }

    // Warnings más importantes
    if (analysis.warnings.length > 0) {
        logger.info(`\n⚠️  WARNINGS ENCONTRADOS (${analysis.warnings.length.toLocaleString()}):`);
        logger.info('─'.repeat(80));
        
        // Agrupar por categoría
        const warningsByCategory = new Map<string, number>();
        analysis.warnings.forEach(w => {
            warningsByCategory.set(w.category, (warningsByCategory.get(w.category) || 0) + 1);
        });

        Array.from(warningsByCategory.entries())
            .sort((a, b) => b[1] - a[1])
            .forEach(([category, count]) => {
                logger.info(`   ${category}: ${count.toLocaleString()}`);
            });
    }

    logger.info('\n' + '='.repeat(80) + '\n');
}

// Ejecutar análisis
async function main() {
    const logFileName = process.argv[2] || 'backend_20260116_151503.log';
    const logPath = path.join(process.cwd(), `logs/${logFileName}`);

    if (!fs.existsSync(logPath)) {
        logger.error(`❌ Archivo de log no encontrado: ${logPath}`);
        process.exit(1);
    }

    logger.info(`📊 Analizando log: ${logFileName}`);
    logger.info(`📁 Ruta: ${logPath}\n`);

    const analysis = await analyzeLogStreaming(logPath);
    printAnalysis(analysis, logPath);
}

main().catch(logger.error);
