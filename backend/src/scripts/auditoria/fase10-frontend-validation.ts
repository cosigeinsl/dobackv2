/**
 * 🔍 FASE 10 - AUDITORÍA DE FRONTEND
 * 
 * ⚠️ REGLAS OBLIGATORIAS:
 * 1. El frontend NO debe calcular distancias, velocidades, tiempos, rotativo ni KPIs
 * 2. El frontend NO debe "corregir" nada que venga del backend
 * 3. El frontend SOLO debe formatear y representar datos
 * 4. Buscar todos los cálculos en el frontend y clasificarlos en:
 *    - ❌ Cálculo NEGADO (debe desaparecer)
 *    - ⚠️ Cálculo dudoso (revisar)
 *    - ✅ Cálculo permitido (solo presentación)
 * 5. Comparar backend vs frontend end-to-end para cada vista principal
 * 
 * IMPORTANTE: Esta auditoría valida que la interfaz no se inventa nada por el camino.
 */

import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const logger = {
    info: (msg: string, meta?: any) => console.log(`[INFO] ${msg}`, meta || ''),
    warn: (msg: string, meta?: any) => console.warn(`[WARN] ${msg}`, meta || ''),
    error: (msg: string, meta?: any) => console.error(`[ERROR] ${msg}`, meta || '')
};

interface CalculationFinding {
    file: string;
    line: number;
    code: string;
    type: 'NEGADO' | 'DUDOSO' | 'PERMITIDO';
    reason: string;
    action: string;
}

interface FrontendAuditReport {
    summary: {
        totalFilesScanned: number;
        totalCalculationsFound: number;
        negados: number;
        dudosos: number;
        permitidos: number;
    };
    calculations: CalculationFinding[];
    metadata: {
        fechaEjecucion: string;
        version: string;
        ambito: string;
    };
}

// Patrones de búsqueda para cálculos prohibidos
const PROHIBITED_PATTERNS = [
    // Cálculos de distancia
    {
        pattern: /(distance|distancia|km|kilometros)\s*[=:]\s*.*haversine|haversine.*distance/i,
        type: 'NEGADO' as const,
        reason: 'Cálculo de distancia en frontend (debe venir del backend)',
        action: 'Eliminar cálculo, usar valor del backend'
    },
    {
        pattern: /(distance|distancia|km)\s*[=:]\s*.*reduce|\.reduce\(.*distance/i,
        type: 'NEGADO' as const,
        reason: 'Suma de distancias en frontend (debe venir del backend)',
        action: 'Eliminar suma, usar total del backend'
    },
    // Cálculos de velocidad
    {
        pattern: /(speed|velocidad|kmh|km\/h)\s*[=:]\s*.*distance.*\/.*time|distance.*\/.*duration/i,
        type: 'NEGADO' as const,
        reason: 'Cálculo de velocidad en frontend (debe venir del backend)',
        action: 'Eliminar cálculo, usar velocidad del backend'
    },
    {
        pattern: /(avgSpeed|averageSpeed|velocidad.*promedio)\s*[=:]\s*.*reduce|\.reduce\(.*speed/i,
        type: 'NEGADO' as const,
        reason: 'Promedio de velocidad en frontend (debe venir del backend)',
        action: 'Eliminar promedio, usar valor del backend'
    },
    // Cálculos de tiempo
    {
        pattern: /(duration|tiempo|seconds|minutes|hours)\s*[=:]\s*.*timestamp.*-.*timestamp|new Date.*-.*new Date/i,
        type: 'NEGADO' as const,
        reason: 'Cálculo de duración desde timestamps en frontend (debe venir del backend)',
        action: 'Eliminar cálculo, usar duración del backend'
    },
    {
        pattern: /(totalTime|tiempoTotal)\s*[=:]\s*.*reduce|\.reduce\(.*duration|\.reduce\(.*seconds/i,
        type: 'NEGADO' as const,
        reason: 'Suma de tiempos en frontend (debe venir del backend)',
        action: 'Eliminar suma, usar total del backend'
    },
    // Cálculos de rotativo
    {
        pattern: /(rotativo|beacon|sirena).*percentage|percentage.*rotativo|rotativo.*\/.*100|rotativo.*\*.*100/i,
        type: 'NEGADO' as const,
        reason: 'Cálculo de porcentaje de rotativo en frontend (debe venir del backend)',
        action: 'Eliminar cálculo, usar porcentaje del backend'
    },
    // Cálculos de porcentajes generales
    {
        pattern: /(percentage|porcentaje)\s*[=:]\s*.*\/\s*100|.*\*\s*100.*percentage/i,
        type: 'DUDOSO' as const,
        reason: 'Cálculo de porcentaje en frontend (revisar si es solo formateo)',
        action: 'Revisar: si es solo formateo (0.87 → 87%), está permitido. Si calcula desde valores base, mover al backend'
    },
    // Agregaciones sospechosas
    {
        pattern: /\.reduce\(.*\(acc.*\+.*\)|\.reduce\(.*sum|total.*\+.*distance|total.*\+.*speed|total.*\+.*time/i,
        type: 'DUDOSO' as const,
        reason: 'Agregación de KPIs en frontend (revisar si debería venir del backend)',
        action: 'Revisar: si agrega KPIs de múltiples sesiones, debería venir del backend. Si solo suma para UI, puede estar permitido'
    }
];

// Patrones permitidos (solo formateo)
const ALLOWED_PATTERNS = [
    {
        pattern: /toFixed\(|toLocaleString\(|formatNumber\(|formatKm\(|formatPercent\(|formatDuration\(/i,
        type: 'PERMITIDO' as const,
        reason: 'Formateo de números (permitido)',
        action: 'OK - Solo formateo'
    },
    {
        pattern: /Math\.floor\(.*\/\s*3600\)|Math\.floor\(.*\/\s*60\)|padStart\(|toString\(\)/i,
        type: 'PERMITIDO' as const,
        reason: 'Formateo de tiempo (permitido)',
        action: 'OK - Solo formateo'
    },
    {
        pattern: /\.map\(|\.filter\(|\.sort\(|\.slice\(/i,
        type: 'PERMITIDO' as const,
        reason: 'Transformación de arrays para UI (permitido)',
        action: 'OK - Solo transformación para UI'
    }
];

/**
 * Escanea un archivo TypeScript/TSX buscando cálculos
 */
function scanFile(filePath: string): CalculationFinding[] {
    const findings: CalculationFinding[] = [];
    
    try {
        const content = readFileSync(filePath, 'utf-8');
        const lines = content.split('\n');

        lines.forEach((line, index) => {
            const lineNumber = index + 1;
            const trimmedLine = line.trim();

            // Buscar patrones prohibidos
            for (const pattern of PROHIBITED_PATTERNS) {
                if (pattern.pattern.test(trimmedLine)) {
                    findings.push({
                        file: filePath,
                        line: lineNumber,
                        code: trimmedLine.substring(0, 100), // Primeros 100 caracteres
                        type: pattern.type,
                        reason: pattern.reason,
                        action: pattern.action
                    });
                }
            }

            // Buscar patrones permitidos (para documentar)
            for (const pattern of ALLOWED_PATTERNS) {
                if (pattern.pattern.test(trimmedLine)) {
                    findings.push({
                        file: filePath,
                        line: lineNumber,
                        code: trimmedLine.substring(0, 100),
                        type: 'PERMITIDO',
                        reason: pattern.reason,
                        action: pattern.action
                    });
                }
            }
        });
    } catch (error: any) {
        logger.warn(`Error escaneando archivo ${filePath}:`, error.message);
    }

    return findings;
}

/**
 * Escanea recursivamente un directorio
 */
function scanDirectory(dirPath: string, extensions: string[] = ['.ts', '.tsx']): CalculationFinding[] {
    const findings: CalculationFinding[] = [];

    try {
        const entries = readdirSync(dirPath);

        for (const entry of entries) {
            const fullPath = join(dirPath, entry);
            const stat = statSync(fullPath);

            if (stat.isDirectory()) {
                // Ignorar node_modules, .git, etc.
                if (!entry.startsWith('.') && entry !== 'node_modules' && entry !== 'dist' && entry !== 'build') {
                    findings.push(...scanDirectory(fullPath, extensions));
                }
            } else if (stat.isFile()) {
                const ext = entry.substring(entry.lastIndexOf('.'));
                if (extensions.includes(ext)) {
                    findings.push(...scanFile(fullPath));
                }
            }
        }
    } catch (error: any) {
        logger.warn(`Error escaneando directorio ${dirPath}:`, error.message);
    }

    return findings;
}

/**
 * Función principal de auditoría
 */
export async function auditFase10Frontend(): Promise<FrontendAuditReport> {
    logger.info('🔍 Iniciando FASE 10 - Auditoría de Frontend', {
        nota: '⚠️ Esta auditoría valida que el frontend NO calcula, solo presenta'
    });

    const frontendPath = join(__dirname, '../../../../frontend/src');
    
    // Verificar que el directorio existe
    try {
        statSync(frontendPath);
    } catch {
        logger.error(`❌ Directorio frontend no encontrado: ${frontendPath}`);
        return {
            summary: {
                totalFilesScanned: 0,
                totalCalculationsFound: 0,
                negados: 0,
                dudosos: 0,
                permitidos: 0
            },
            calculations: [],
            metadata: {
                fechaEjecucion: new Date().toISOString(),
                version: '2.1',
                ambito: 'Frontend completo'
            }
        };
    }

    logger.info(`✅ Escaneando directorio: ${frontendPath}`);

    // Escanear directorio frontend
    const findings = scanDirectory(frontendPath);

    // Filtrar y clasificar
    const negados = findings.filter(f => f.type === 'NEGADO');
    const dudosos = findings.filter(f => f.type === 'DUDOSO');
    const permitidos = findings.filter(f => f.type === 'PERMITIDO');

    const report: FrontendAuditReport = {
        summary: {
            totalFilesScanned: new Set(findings.map(f => f.file)).size,
            totalCalculationsFound: findings.length,
            negados: negados.length,
            dudosos: dudosos.length,
            permitidos: permitidos.length
        },
        calculations: findings,
        metadata: {
            fechaEjecucion: new Date().toISOString(),
            version: '2.1',
            ambito: 'Frontend completo'
        }
    };

    logger.info('✅ FASE 10 completada', {
        totalFilesScanned: report.summary.totalFilesScanned,
        totalCalculationsFound: report.summary.totalCalculationsFound,
        negados: report.summary.negados,
        dudosos: report.summary.dudosos,
        permitidos: report.summary.permitidos
    });

    return report;
}

// Ejecutar si se llama directamente
const isMainModule = import.meta.url === `file://${process.argv[1]}` ||
    import.meta.url.endsWith(process.argv[1]?.replace(/\\/g, '/') || '') ||
    process.argv[1]?.includes('fase10-frontend-validation');

if (isMainModule || process.argv.length > 2) {
    auditFase10Frontend()
        .then(report => {
            // Guardar reporte JSON
            const reportDir = join(__dirname, '../../../../docs/AUDITORIA/reportes');
            mkdirSync(reportDir, { recursive: true });

            const reportPath = join(reportDir, `fase10-frontend-${new Date().toISOString().split('T')[0]}.json`);
            writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf-8');

            logger.info(`✅ Reporte guardado en: ${reportPath}`);

            // Mostrar resumen
            console.log('\n📊 RESUMEN FASE 10 - FRONTEND:');
            console.log(`⚠️ NOTA: Esta auditoría valida que el frontend NO calcula, solo presenta`);
            console.log(`Total archivos escaneados: ${report.summary.totalFilesScanned}`);
            console.log(`Total cálculos encontrados: ${report.summary.totalCalculationsFound}`);
            console.log(`❌ Cálculos NEGADOS: ${report.summary.negados}`);
            console.log(`⚠️ Cálculos DUDOSOS: ${report.summary.dudosos}`);
            console.log(`✅ Cálculos PERMITIDOS: ${report.summary.permitidos}`);

            if (report.summary.negados > 0) {
                console.log(`\n❌ CÁLCULOS NEGADOS (deben eliminarse):`);
                report.calculations
                    .filter(c => c.type === 'NEGADO')
                    .slice(0, 10)
                    .forEach((calc, i) => {
                        console.log(`${i + 1}. ${calc.file}:${calc.line}`);
                        console.log(`   Código: ${calc.code}`);
                        console.log(`   Razón: ${calc.reason}`);
                        console.log(`   Acción: ${calc.action}`);
                        console.log('');
                    });
                if (report.summary.negados > 10) {
                    console.log(`... y ${report.summary.negados - 10} cálculos negados más`);
                }
            }

            if (report.summary.dudosos > 0) {
                console.log(`\n⚠️ CÁLCULOS DUDOSOS (revisar):`);
                report.calculations
                    .filter(c => c.type === 'DUDOSO')
                    .slice(0, 10)
                    .forEach((calc, i) => {
                        console.log(`${i + 1}. ${calc.file}:${calc.line}`);
                        console.log(`   Código: ${calc.code}`);
                        console.log(`   Razón: ${calc.reason}`);
                        console.log(`   Acción: ${calc.action}`);
                        console.log('');
                    });
                if (report.summary.dudosos > 10) {
                    console.log(`... y ${report.summary.dudosos - 10} cálculos dudosos más`);
                }
            }

            process.exit(0);
        })
        .catch(error => {
            logger.error('❌ Error en auditoría FASE 10:', error);
            process.exit(1);
        });
}

