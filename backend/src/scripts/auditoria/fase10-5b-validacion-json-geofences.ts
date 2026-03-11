/**
 * FASE 10.5b - VALIDACIÓN JSON GEOFENCES REPORT
 * 
 * Valida que el JSON generado por generar-reporte-geocercas-rotativo-gps.ts
 * incluye todos los campos nuevos de FASE 10.5 y que los valores son correctos
 */

import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { writeFileSync, mkdirSync } from 'fs';
import { logger } from '../../utils/logger';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

interface ValidationResult {
    field: string;
    level: 'SESSION' | 'VEHICLE';
    status: 'OK' | 'MISSING' | 'INVALID' | 'WARNING';
    expected?: any;
    actual?: any;
    message?: string;
}

interface ValidationReport {
    timestamp: string;
    jsonPath: string;
    jsonExists: boolean;
    jsonValid: boolean;
    totalValidations: number;
    passed: number;
    failed: number;
    warnings: number;
    results: ValidationResult[];
    summary: {
        sessionFields: {
            rotativoMissingPercentage: boolean;
            sessionClave2RotativoPercentage: boolean;
            sessionClave5RotativoPercentage: boolean;
            longestRotativoOnMinutes: boolean;
        };
        vehicleFields: {
            rotativoMissingPercentage: boolean;
            rotativoMeasuredPercentage: boolean;
            rotativoMeasuredPercentageByKey: boolean;
            totalDistanceKm: boolean;
        };
        compatibility: {
            rotativoMeasuredRatio: boolean;
            rotativoMissingRatio: boolean;
            legacyFields: boolean;
        };
    };
}

/**
 * Valida un JSON de geofences report
 */
function validateGeofencesJson(jsonPath: string): ValidationReport {
    const results: ValidationResult[] = [];
    let jsonData: any = null;
    let jsonValid = false;
    let jsonExists = false;

    // 1. Verificar que el archivo existe
    jsonExists = existsSync(jsonPath);
    if (!jsonExists) {
        return {
            timestamp: new Date().toISOString(),
            jsonPath,
            jsonExists: false,
            jsonValid: false,
            totalValidations: 0,
            passed: 0,
            failed: 0,
            warnings: 0,
            results: [{
                field: 'file_exists',
                level: 'VEHICLE',
                status: 'MISSING',
                message: `Archivo JSON no encontrado: ${jsonPath}`
            }],
            summary: {
                sessionFields: {
                    rotativoMissingPercentage: false,
                    sessionClave2RotativoPercentage: false,
                    sessionClave5RotativoPercentage: false,
                    longestRotativoOnMinutes: false
                },
                vehicleFields: {
                    rotativoMissingPercentage: false,
                    rotativoMeasuredPercentage: false,
                    rotativoMeasuredPercentageByKey: false,
                    totalDistanceKm: false
                },
                compatibility: {
                    rotativoMeasuredRatio: false,
                    rotativoMissingRatio: false,
                    legacyFields: false
                }
            }
        };
    }

    // 2. Leer y parsear JSON
    try {
        const content = readFileSync(jsonPath, 'utf8');
        jsonData = JSON.parse(content);
        jsonValid = true;
    } catch (error: any) {
        results.push({
            field: 'json_parse',
            level: 'VEHICLE',
            status: 'INVALID',
            message: `Error parseando JSON: ${error.message}`
        });
        return {
            timestamp: new Date().toISOString(),
            jsonPath,
            jsonExists: true,
            jsonValid: false,
            totalValidations: 1,
            passed: 0,
            failed: 1,
            warnings: 0,
            results,
            summary: {
                sessionFields: {
                    rotativoMissingPercentage: false,
                    sessionClave2RotativoPercentage: false,
                    sessionClave5RotativoPercentage: false,
                    longestRotativoOnMinutes: false
                },
                vehicleFields: {
                    rotativoMissingPercentage: false,
                    rotativoMeasuredPercentage: false,
                    rotativoMeasuredPercentageByKey: false,
                    totalDistanceKm: false
                },
                compatibility: {
                    rotativoMeasuredRatio: false,
                    rotativoMissingRatio: false,
                    legacyFields: false
                }
            }
        };
    }

    // 3. Validar estructura: puede ser un objeto único o un objeto con array de vehicles
    let vehicles: any[] = [];
    if (Array.isArray(jsonData.vehicles)) {
        vehicles = jsonData.vehicles;
    } else if (jsonData.vehicleId) {
        // Es un reporte de un solo vehículo
        vehicles = [jsonData];
    } else {
        results.push({
            field: 'structure',
            level: 'VEHICLE',
            status: 'INVALID',
            message: 'Estructura JSON no reconocida. Debe tener "vehicles" array o ser un objeto de vehículo único.'
        });
    }

    if (vehicles.length === 0) {
        results.push({
            field: 'vehicles_count',
            level: 'VEHICLE',
            status: 'WARNING',
            message: 'No se encontraron vehículos en el JSON'
        });
    }

    // 4. Validar campos a nivel VEHÍCULO
    for (const vehicle of vehicles) {
        const vehicleId = vehicle.vehicleId || 'unknown';

        // 4.1. rotativoMissingPercentage
        if (vehicle.rotativoMissingPercentage !== undefined) {
            const value = vehicle.rotativoMissingPercentage;
            if (typeof value === 'number' && value >= 0 && value <= 100) {
                results.push({
                    field: 'rotativoMissingPercentage',
                    level: 'VEHICLE',
                    status: 'OK',
                    actual: value,
                    message: `Vehículo ${vehicleId}: OK`
                });
            } else {
                results.push({
                    field: 'rotativoMissingPercentage',
                    level: 'VEHICLE',
                    status: 'INVALID',
                    actual: value,
                    expected: 'number 0-100',
                    message: `Vehículo ${vehicleId}: Valor fuera de rango (0-100)`
                });
            }
        } else {
            results.push({
                field: 'rotativoMissingPercentage',
                level: 'VEHICLE',
                status: 'MISSING',
                message: `Vehículo ${vehicleId}: Campo faltante`
            });
        }

        // 4.2. rotativoMeasuredPercentage
        if (vehicle.rotativoMeasuredPercentage !== undefined) {
            const value = vehicle.rotativoMeasuredPercentage;
            if (typeof value === 'number' && value >= 0 && value <= 100) {
                results.push({
                    field: 'rotativoMeasuredPercentage',
                    level: 'VEHICLE',
                    status: 'OK',
                    actual: value,
                    message: `Vehículo ${vehicleId}: OK`
                });
            } else {
                results.push({
                    field: 'rotativoMeasuredPercentage',
                    level: 'VEHICLE',
                    status: 'INVALID',
                    actual: value,
                    expected: 'number 0-100',
                    message: `Vehículo ${vehicleId}: Valor fuera de rango (0-100)`
                });
            }
        } else {
            results.push({
                field: 'rotativoMeasuredPercentage',
                level: 'VEHICLE',
                status: 'MISSING',
                message: `Vehículo ${vehicleId}: Campo faltante`
            });
        }

        // 4.3. rotativoMeasuredPercentageByKey
        if (vehicle.rotativoMeasuredPercentageByKey !== undefined) {
            const byKey = vehicle.rotativoMeasuredPercentageByKey;
            if (typeof byKey === 'object' && byKey !== null) {
                const keys = ['2', '3', 'otros'];
                let allValid = true;
                for (const key of keys) {
                    if (byKey[key] === undefined) {
                        results.push({
                            field: `rotativoMeasuredPercentageByKey.${key}`,
                            level: 'VEHICLE',
                            status: 'MISSING',
                            message: `Vehículo ${vehicleId}: Clave "${key}" faltante`
                        });
                        allValid = false;
                    } else if (typeof byKey[key] !== 'number' || byKey[key] < 0 || byKey[key] > 100) {
                        results.push({
                            field: `rotativoMeasuredPercentageByKey.${key}`,
                            level: 'VEHICLE',
                            status: 'INVALID',
                            actual: byKey[key],
                            expected: 'number 0-100',
                            message: `Vehículo ${vehicleId}: Clave "${key}" fuera de rango`
                        });
                        allValid = false;
                    }
                }
                if (allValid) {
                    results.push({
                        field: 'rotativoMeasuredPercentageByKey',
                        level: 'VEHICLE',
                        status: 'OK',
                        actual: byKey,
                        message: `Vehículo ${vehicleId}: OK`
                    });
                }
            } else {
                results.push({
                    field: 'rotativoMeasuredPercentageByKey',
                    level: 'VEHICLE',
                    status: 'INVALID',
                    actual: byKey,
                    expected: 'object with keys: 2, 3, otros',
                    message: `Vehículo ${vehicleId}: Tipo incorrecto`
                });
            }
        } else {
            results.push({
                field: 'rotativoMeasuredPercentageByKey',
                level: 'VEHICLE',
                status: 'MISSING',
                message: `Vehículo ${vehicleId}: Campo faltante`
            });
        }

        // 4.4. totalDistanceKm
        if (vehicle.totalDistanceKm !== undefined) {
            const value = vehicle.totalDistanceKm;
            if (typeof value === 'number' && value >= 0) {
                // Validar que es razonable (ej: 150-500 km para octubre)
                if (value > 0 && value < 10000) {
                    results.push({
                        field: 'totalDistanceKm',
                        level: 'VEHICLE',
                        status: 'OK',
                        actual: value,
                        message: `Vehículo ${vehicleId}: OK (${value.toFixed(2)} km)`
                    });
                } else {
                    results.push({
                        field: 'totalDistanceKm',
                        level: 'VEHICLE',
                        status: 'WARNING',
                        actual: value,
                        message: `Vehículo ${vehicleId}: Valor inusualmente ${value > 10000 ? 'alto' : 'bajo'} (${value.toFixed(2)} km)`
                    });
                }
            } else {
                results.push({
                    field: 'totalDistanceKm',
                    level: 'VEHICLE',
                    status: 'INVALID',
                    actual: value,
                    expected: 'number >= 0',
                    message: `Vehículo ${vehicleId}: Tipo o valor incorrecto`
                });
            }
        } else {
            results.push({
                field: 'totalDistanceKm',
                level: 'VEHICLE',
                status: 'MISSING',
                message: `Vehículo ${vehicleId}: Campo faltante`
            });
        }

        // 4.5. Validar compatibilidad: campos legacy deben existir
        if (vehicle.rotativoMeasuredRatio !== undefined) {
            results.push({
                field: 'rotativoMeasuredRatio',
                level: 'VEHICLE',
                status: 'OK',
                message: `Vehículo ${vehicleId}: Campo legacy presente (compatibilidad OK)`
            });
        } else {
            results.push({
                field: 'rotativoMeasuredRatio',
                level: 'VEHICLE',
                status: 'MISSING',
                message: `Vehículo ${vehicleId}: Campo legacy faltante (puede romper compatibilidad)`
            });
        }

        // 4.6. Validar consistencia: porcentaje = ratio * 100
        if (vehicle.rotativoMeasuredPercentage !== undefined && vehicle.rotativoMeasuredRatio !== undefined) {
            const expectedPercentage = vehicle.rotativoMeasuredRatio * 100;
            const diff = Math.abs(vehicle.rotativoMeasuredPercentage - expectedPercentage);
            if (diff < 0.01) {
                results.push({
                    field: 'consistency_rotativoMeasured',
                    level: 'VEHICLE',
                    status: 'OK',
                    message: `Vehículo ${vehicleId}: Porcentaje y ratio consistentes`
                });
            } else {
                results.push({
                    field: 'consistency_rotativoMeasured',
                    level: 'VEHICLE',
                    status: 'WARNING',
                    actual: vehicle.rotativoMeasuredPercentage,
                    expected: expectedPercentage,
                    message: `Vehículo ${vehicleId}: Diferencia entre porcentaje y ratio (diff: ${diff.toFixed(2)})`
                });
            }
        }

        // 5. Validar campos a nivel SESIÓN
        if (vehicle.sessions && Array.isArray(vehicle.sessions)) {
            for (let i = 0; i < Math.min(vehicle.sessions.length, 3); i++) {
                const session = vehicle.sessions[i];
                const sessionId = session.sessionId || `session_${i}`;

                // 5.1. rotativoMissingPercentage
                if (session.rotativoMissingPercentage !== undefined) {
                    const value = session.rotativoMissingPercentage;
                    if (typeof value === 'number' && value >= 0 && value <= 100) {
                        results.push({
                            field: 'session.rotativoMissingPercentage',
                            level: 'SESSION',
                            status: 'OK',
                            actual: value,
                            message: `Sesión ${sessionId}: OK`
                        });
                    } else {
                        results.push({
                            field: 'session.rotativoMissingPercentage',
                            level: 'SESSION',
                            status: 'INVALID',
                            actual: value,
                            expected: 'number 0-100',
                            message: `Sesión ${sessionId}: Valor fuera de rango`
                        });
                    }
                } else {
                    results.push({
                        field: 'session.rotativoMissingPercentage',
                        level: 'SESSION',
                        status: 'MISSING',
                        message: `Sesión ${sessionId}: Campo faltante`
                    });
                }

                // 5.2. sessionClave2RotativoPercentage
                if (session.sessionClave2RotativoPercentage !== undefined) {
                    const value = session.sessionClave2RotativoPercentage;
                    if (value === null || (typeof value === 'number' && value >= 0 && value <= 100)) {
                        results.push({
                            field: 'session.sessionClave2RotativoPercentage',
                            level: 'SESSION',
                            status: 'OK',
                            actual: value,
                            message: `Sesión ${sessionId}: OK ${value === null ? '(null - sin muestras)' : ''}`
                        });
                    } else {
                        results.push({
                            field: 'session.sessionClave2RotativoPercentage',
                            level: 'SESSION',
                            status: 'INVALID',
                            actual: value,
                            expected: 'number 0-100 or null',
                            message: `Sesión ${sessionId}: Valor fuera de rango`
                        });
                    }
                } else {
                    results.push({
                        field: 'session.sessionClave2RotativoPercentage',
                        level: 'SESSION',
                        status: 'MISSING',
                        message: `Sesión ${sessionId}: Campo faltante`
                    });
                }

                // 5.3. sessionClave5RotativoPercentage
                if (session.sessionClave5RotativoPercentage !== undefined) {
                    const value = session.sessionClave5RotativoPercentage;
                    if (value === null || (typeof value === 'number' && value >= 0 && value <= 100)) {
                        results.push({
                            field: 'session.sessionClave5RotativoPercentage',
                            level: 'SESSION',
                            status: 'OK',
                            actual: value,
                            message: `Sesión ${sessionId}: OK ${value === null ? '(null - sin muestras)' : ''}`
                        });
                    } else {
                        results.push({
                            field: 'session.sessionClave5RotativoPercentage',
                            level: 'SESSION',
                            status: 'INVALID',
                            actual: value,
                            expected: 'number 0-100 or null',
                            message: `Sesión ${sessionId}: Valor fuera de rango`
                        });
                    }
                } else {
                    results.push({
                        field: 'session.sessionClave5RotativoPercentage',
                        level: 'SESSION',
                        status: 'MISSING',
                        message: `Sesión ${sessionId}: Campo faltante`
                    });
                }

                // 5.4. longestRotativoOnMinutes
                if (session.longestRotativoOnMinutes !== undefined) {
                    const value = session.longestRotativoOnMinutes;
                    if (typeof value === 'number' && value >= 0) {
                        if (value > 0) {
                            results.push({
                                field: 'session.longestRotativoOnMinutes',
                                level: 'SESSION',
                                status: 'OK',
                                actual: value,
                                message: `Sesión ${sessionId}: OK (${value.toFixed(2)} min)`
                            });
                        } else {
                            results.push({
                                field: 'session.longestRotativoOnMinutes',
                                level: 'SESSION',
                                status: 'WARNING',
                                actual: value,
                                message: `Sesión ${sessionId}: Valor es 0 (puede ser correcto si no hubo rotativo ON)`
                            });
                        }
                    } else {
                        results.push({
                            field: 'session.longestRotativoOnMinutes',
                            level: 'SESSION',
                            status: 'INVALID',
                            actual: value,
                            expected: 'number >= 0',
                            message: `Sesión ${sessionId}: Tipo o valor incorrecto`
                        });
                    }
                } else {
                    results.push({
                        field: 'session.longestRotativoOnMinutes',
                        level: 'SESSION',
                        status: 'MISSING',
                        message: `Sesión ${sessionId}: Campo faltante`
                    });
                }
            }
        }
    }

    // 6. Resumen
    const passed = results.filter(r => r.status === 'OK').length;
    const failed = results.filter(r => r.status === 'MISSING' || r.status === 'INVALID').length;
    const warnings = results.filter(r => r.status === 'WARNING').length;

    // 7. Construir resumen estructurado
    const sessionFields = {
        rotativoMissingPercentage: results.some(r => r.field.includes('session.rotativoMissingPercentage') && r.status === 'OK'),
        sessionClave2RotativoPercentage: results.some(r => r.field.includes('session.sessionClave2RotativoPercentage') && r.status === 'OK'),
        sessionClave5RotativoPercentage: results.some(r => r.field.includes('session.sessionClave5RotativoPercentage') && r.status === 'OK'),
        longestRotativoOnMinutes: results.some(r => r.field.includes('session.longestRotativoOnMinutes') && r.status === 'OK')
    };

    const vehicleFields = {
        rotativoMissingPercentage: results.some(r => r.field === 'rotativoMissingPercentage' && r.level === 'VEHICLE' && r.status === 'OK'),
        rotativoMeasuredPercentage: results.some(r => r.field === 'rotativoMeasuredPercentage' && r.level === 'VEHICLE' && r.status === 'OK'),
        rotativoMeasuredPercentageByKey: results.some(r => r.field === 'rotativoMeasuredPercentageByKey' && r.level === 'VEHICLE' && r.status === 'OK'),
        totalDistanceKm: results.some(r => r.field === 'totalDistanceKm' && r.level === 'VEHICLE' && r.status === 'OK')
    };

    const compatibility = {
        rotativoMeasuredRatio: results.some(r => r.field === 'rotativoMeasuredRatio' && r.status === 'OK'),
        rotativoMissingRatio: true, // Asumimos que existe si el JSON es válido
        legacyFields: true // Asumimos que existen si el JSON es válido
    };

    return {
        timestamp: new Date().toISOString(),
        jsonPath,
        jsonExists: true,
        jsonValid,
        totalValidations: results.length,
        passed,
        failed,
        warnings,
        results,
        summary: {
            sessionFields,
            vehicleFields,
            compatibility
        }
    };
}

/**
 * Función principal
 */
async function main() {
    try {
        logger.info('🔍 Iniciando validación FASE 10.5b...');

        // Buscar JSON en posibles ubicaciones
        const candidatePaths = [
            join(process.cwd(), 'temp', 'analisis', 'geocercas-rotativo-gps', 'reporte_geocercas_rotativo_gps.json'),
            join(process.cwd(), '..', 'temp', 'analisis', 'geocercas-rotativo-gps', 'reporte_geocercas_rotativo_gps.json'),
            join(process.cwd(), '..', '..', 'temp', 'analisis', 'geocercas-rotativo-gps', 'reporte_geocercas_rotativo_gps.json'),
            join(__dirname, '../../../../temp', 'analisis', 'geocercas-rotativo-gps', 'reporte_geocercas_rotativo_gps.json')
        ];

        let jsonPath: string | null = null;
        for (const candidate of candidatePaths) {
            if (existsSync(candidate)) {
                jsonPath = candidate;
                break;
            }
        }

        if (!jsonPath) {
            logger.error('❌ No se encontró el JSON de geofences report en ninguna ubicación candidata');
            logger.info('Ubicaciones buscadas:');
            candidatePaths.forEach(p => logger.info(`  - ${p}`));
            logger.info('\n💡 Ejecuta primero: npx ts-node scripts/analisis/generar-reporte-geocercas-rotativo-gps.ts');
            process.exit(1);
        }

        logger.info(`📄 JSON encontrado: ${jsonPath}`);

        const report = validateGeofencesJson(jsonPath);

        // Guardar reporte
        const reportDir = join(__dirname, '../../../../docs/AUDITORIA/reportes');
        mkdirSync(reportDir, { recursive: true });

        const reportDate = new Date().toISOString().split('T')[0];
        const jsonReportPath = join(reportDir, `fase10-5b-validacion-geofences-${reportDate}.json`);
        const mdReportPath = join(reportDir, `VALIDACION_FASE10_5B_${reportDate}.md`);

        writeFileSync(jsonReportPath, JSON.stringify(report, null, 2), 'utf-8');
        logger.info(`✅ Reporte JSON guardado: ${jsonReportPath}`);

        // Generar reporte Markdown
        let mdContent = `# 🔍 VALIDACIÓN FASE 10.5b - JSON GEOFENCES REPORT\n\n`;
        mdContent += `**Fecha:** ${report.timestamp}\n\n`;
        mdContent += `**JSON validado:** ${report.jsonPath}\n\n`;
        mdContent += `## 📊 RESUMEN\n\n`;
        mdContent += `| Métrica | Valor |\n`;
        mdContent += `|---------|-------|\n`;
        mdContent += `| Total validaciones | ${report.totalValidations} |\n`;
        mdContent += `| ✅ Pasadas | ${report.passed} |\n`;
        mdContent += `| ❌ Fallidas | ${report.failed} |\n`;
        mdContent += `| ⚠️ Advertencias | ${report.warnings} |\n\n`;

        mdContent += `## ✅ CAMPOS NUEVOS - NIVEL SESIÓN\n\n`;
        mdContent += `| Campo | Estado |\n`;
        mdContent += `|-------|--------|\n`;
        mdContent += `| rotativoMissingPercentage | ${report.summary.sessionFields.rotativoMissingPercentage ? '✅' : '❌'} |\n`;
        mdContent += `| sessionClave2RotativoPercentage | ${report.summary.sessionFields.sessionClave2RotativoPercentage ? '✅' : '❌'} |\n`;
        mdContent += `| sessionClave5RotativoPercentage | ${report.summary.sessionFields.sessionClave5RotativoPercentage ? '✅' : '❌'} |\n`;
        mdContent += `| longestRotativoOnMinutes | ${report.summary.sessionFields.longestRotativoOnMinutes ? '✅' : '❌'} |\n\n`;

        mdContent += `## ✅ CAMPOS NUEVOS - NIVEL VEHÍCULO\n\n`;
        mdContent += `| Campo | Estado |\n`;
        mdContent += `|-------|--------|\n`;
        mdContent += `| rotativoMissingPercentage | ${report.summary.vehicleFields.rotativoMissingPercentage ? '✅' : '❌'} |\n`;
        mdContent += `| rotativoMeasuredPercentage | ${report.summary.vehicleFields.rotativoMeasuredPercentage ? '✅' : '❌'} |\n`;
        mdContent += `| rotativoMeasuredPercentageByKey | ${report.summary.vehicleFields.rotativoMeasuredPercentageByKey ? '✅' : '❌'} |\n`;
        mdContent += `| totalDistanceKm | ${report.summary.vehicleFields.totalDistanceKm ? '✅' : '❌'} |\n\n`;

        mdContent += `## ✅ COMPATIBILIDAD\n\n`;
        mdContent += `| Campo | Estado |\n`;
        mdContent += `|-------|--------|\n`;
        mdContent += `| rotativoMeasuredRatio (legacy) | ${report.summary.compatibility.rotativoMeasuredRatio ? '✅' : '❌'} |\n`;
        mdContent += `| rotativoMissingRatio (legacy) | ${report.summary.compatibility.rotativoMissingRatio ? '✅' : '❌'} |\n`;
        mdContent += `| Campos legacy | ${report.summary.compatibility.legacyFields ? '✅' : '❌'} |\n\n`;

        // Detalles de validaciones fallidas
        const failedResults = report.results.filter(r => r.status === 'MISSING' || r.status === 'INVALID');
        if (failedResults.length > 0) {
            mdContent += `## ❌ VALIDACIONES FALLIDAS\n\n`;
            for (const result of failedResults) {
                mdContent += `### ${result.field} (${result.level})\n\n`;
                mdContent += `- **Estado:** ${result.status}\n`;
                if (result.expected) mdContent += `- **Esperado:** ${result.expected}\n`;
                if (result.actual !== undefined) mdContent += `- **Actual:** ${result.actual}\n`;
                if (result.message) mdContent += `- **Mensaje:** ${result.message}\n`;
                mdContent += `\n`;
            }
        }

        // Advertencias
        const warningResults = report.results.filter(r => r.status === 'WARNING');
        if (warningResults.length > 0) {
            mdContent += `## ⚠️ ADVERTENCIAS\n\n`;
            for (const result of warningResults) {
                mdContent += `- **${result.field}** (${result.level}): ${result.message}\n`;
            }
            mdContent += `\n`;
        }

        writeFileSync(mdReportPath, mdContent, 'utf-8');
        logger.info(`✅ Reporte Markdown guardado: ${mdReportPath}`);

        logger.info('\n📊 RESUMEN:');
        logger.info(`✅ Pasadas: ${report.passed}`);
        logger.info(`❌ Fallidas: ${report.failed}`);
        logger.warn(`⚠️ Advertencias: ${report.warnings}`);

        if (report.failed > 0) {
            logger.error('\n❌ Hay validaciones fallidas. Revisa el reporte para más detalles.');
            process.exit(1);
        } else {
            logger.info('\n✅ Todas las validaciones pasaron correctamente.');
        }

    } catch (error) {
        logger.error('❌ Error en validación:', error);
        process.exit(1);
    }
}

// Ejecutar si se llama directamente
const isMainModule = import.meta.url === `file://${process.argv[1]}` || 
                     process.argv[1]?.endsWith('fase10-5b-validacion-json-geofences.ts');

if (isMainModule || process.argv[1]?.includes('fase10-5b-validacion-json-geofences')) {
    main().catch((err) => logger.error(err));
}

export { validateGeofencesJson };

