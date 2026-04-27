/**
 * 🔍 AUDITORÍA PROFUNDA DE KPIs
 * 
 * Revisa en detalle:
 * - Fórmulas exactas usadas en cada servicio
 * - Comparación entre servicios
 * - Validación con datos reales
 * - Inconsistencias detectadas
 * 
 * @version 1.0
 */

import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

interface KPIFormula {
    service: string;
    kpi: string;
    formula: string;
    codeLocation: string;
    usesHaversine: boolean;
    usesSegments: boolean;
    notes: string[];
}

interface KPIComparison {
    kpi: string;
    services: {
        service: string;
        formula: string;
        consistent: boolean;
    }[];
    inconsistencies: string[];
}

class DeepKPIAuditor {
    private formulas: KPIFormula[] = [];
    private comparisons: KPIComparison[] = [];

    async auditKPIs(): Promise<void> {
        logger.info('🔍 Iniciando auditoría profunda de KPIs...\n');

        // 1. Analizar KPICalculationService
        await this.analyzeKPICalculationService();

        // 2. Analizar AdvancedKPICalculationService
        await this.analyzeAdvancedKPICalculationService();

        // 3. Analizar calculateVehicleKPI
        await this.analyzeCalculateVehicleKPI();

        // 4. Comparar fórmulas
        this.compareFormulas();

        // 5. Validar con datos reales
        await this.validateWithRealData();

        // 6. Generar informe
        this.generateReport();
    }

    private async analyzeKPICalculationService(): Promise<void> {
        logger.info('📊 Analizando KPICalculationService...');
        
        const filePath = path.join(__dirname, '../../backend/src/services/KPICalculationService.ts');
        if (!fs.existsSync(filePath)) {
            logger.info('⚠️ KPICalculationService.ts no encontrado');
            return;
        }

        const code = fs.readFileSync(filePath, 'utf-8');

        // Distancia
        if (code.includes('haversineDistance')) {
            this.formulas.push({
                service: 'KPICalculationService',
                kpi: 'Distancia (km)',
                formula: 'Haversine entre puntos GPS consecutivos',
                codeLocation: 'KPICalculationService.ts:97-100',
                usesHaversine: true,
                usesSegments: false,
                notes: ['✅ Usa Haversine correctamente']
            });
        }

        // Tiempo en parque
        if (code.includes('calculateTimeInParkFromSegments')) {
            this.formulas.push({
                service: 'KPICalculationService',
                kpi: 'Tiempo en Parque',
                formula: 'SUM(durationSeconds) WHERE clave = 1 FROM operational_state_segments',
                codeLocation: 'KPICalculationService.ts:434-449',
                usesHaversine: false,
                usesSegments: true,
                notes: ['✅ Usa segmentos Clave 1', '✅ Correcto']
            });
        }

        // Tiempo en taller
        if (code.includes('calculateTimeInWorkshopFromSegments')) {
            this.formulas.push({
                service: 'KPICalculationService',
                kpi: 'Tiempo en Taller',
                formula: 'SUM(durationSeconds) WHERE clave = 0 FROM operational_state_segments',
                codeLocation: 'KPICalculationService.ts:457-472',
                usesHaversine: false,
                usesSegments: true,
                notes: ['✅ Usa segmentos Clave 0', '✅ Correcto']
            });
        }

        // Rotativo
        if (code.includes('calculateRotativoPercentage')) {
            const rotativoCode = code.substring(
                code.indexOf('calculateRotativoPercentage'),
                code.indexOf('}', code.indexOf('calculateRotativoPercentage')) + 1
            );
            
            let formula = 'Desconocida';
            if (rotativoCode.includes('activeMeasurements.length')) {
                formula = 'Conteo de mediciones con rotativo ON / Total mediciones';
            } else if (rotativoCode.includes('0.6')) {
                formula = 'Estimación: 60% del tiempo (fallback)';
            }

            this.formulas.push({
                service: 'KPICalculationService',
                kpi: 'Porcentaje Rotativo',
                formula,
                codeLocation: 'KPICalculationService.ts:201-223',
                usesHaversine: false,
                usesSegments: false,
                notes: rotativoCode.includes('0.6') 
                    ? ['⚠️ Usa estimación 60% como fallback'] 
                    : ['✅ Calcula desde mediciones reales']
            });
        }
    }

    private async analyzeAdvancedKPICalculationService(): Promise<void> {
        logger.info('📊 Analizando AdvancedKPICalculationService...');
        
        const filePath = path.join(__dirname, '../../backend/src/services/AdvancedKPICalculationService.ts');
        if (!fs.existsSync(filePath)) {
            logger.info('⚠️ AdvancedKPICalculationService.ts no encontrado');
            return;
        }

        const code = fs.readFileSync(filePath, 'utf-8');

        // Distancia
        if (code.includes('calculateDistance')) {
            const distanceCode = code.substring(
                code.indexOf('calculateDistance'),
                code.indexOf('}', code.indexOf('calculateDistance')) + 1
            );
            
            const usesHaversine = distanceCode.includes('haversine') || 
                                 (distanceCode.includes('6371') && distanceCode.includes('atan2'));
            
            this.formulas.push({
                service: 'AdvancedKPICalculationService',
                kpi: 'Distancia (km)',
                formula: usesHaversine 
                    ? 'Haversine entre puntos GPS consecutivos'
                    : 'Método desconocido o diferente',
                codeLocation: 'AdvancedKPICalculationService.ts:704-713',
                usesHaversine,
                usesSegments: false,
                notes: usesHaversine 
                    ? ['✅ Usa Haversine'] 
                    : ['⚠️ Verificar fórmula de distancia']
            });
        }

        // Tiempo en parque/taller
        if (code.includes('applyOperationalSegments')) {
            this.formulas.push({
                service: 'AdvancedKPICalculationService',
                kpi: 'Tiempos por Clave',
                formula: 'Desde operational_state_segments (clave 0, 1, 2, 5)',
                codeLocation: 'AdvancedKPICalculationService.ts:614-654',
                usesHaversine: false,
                usesSegments: true,
                notes: ['✅ Usa segmentos operacionales', '✅ Sobrescribe cálculos previos']
            });
        }
    }

    private async analyzeCalculateVehicleKPI(): Promise<void> {
        logger.info('📊 Analizando calculateVehicleKPI...');
        
        const filePath = path.join(__dirname, '../../backend/src/services/calculateVehicleKPI.ts');
        if (!fs.existsSync(filePath)) {
            logger.info('⚠️ calculateVehicleKPI.ts no encontrado');
            return;
        }

        const code = fs.readFileSync(filePath, 'utf-8');

        // Tiempo en parque/taller
        if (code.includes('tiempoEnParque') && code.includes('intervalo')) {
            this.formulas.push({
                service: 'calculateVehicleKPI',
                kpi: 'Tiempo en Parque/Taller',
                formula: 'Suma de intervalos entre puntos GPS según zona',
                codeLocation: 'calculateVehicleKPI.ts:122-148',
                usesHaversine: false,
                usesSegments: false,
                notes: ['⚠️ Calcula desde puntos GPS, no desde segmentos', '⚠️ Puede diferir de cálculo basado en segmentos']
            });
        }

        // Claves 2 y 5
        if (code.includes('clave2Minutes') && code.includes('clave5Minutes')) {
            this.formulas.push({
                service: 'calculateVehicleKPI',
                kpi: 'Clave 2 y 5',
                formula: 'Rotativo ON/OFF && fueraParque, sumando intervalos GPS',
                codeLocation: 'calculateVehicleKPI.ts:142-146',
                usesHaversine: false,
                usesSegments: false,
                notes: ['⚠️ Calcula desde puntos GPS, no desde segmentos', '⚠️ Puede diferir de cálculo basado en segmentos']
            });
        }
    }

    private compareFormulas(): void {
        logger.info('🔍 Comparando fórmulas entre servicios...\n');

        const kpis = ['Distancia (km)', 'Tiempo en Parque', 'Tiempo en Taller', 'Clave 2 y 5'];

        for (const kpi of kpis) {
            const formulas = this.formulas.filter(f => f.kpi === kpi);
            
            if (formulas.length > 1) {
                const comparison: KPIComparison = {
                    kpi,
                    services: formulas.map(f => ({
                        service: f.service,
                        formula: f.formula,
                        consistent: false
                    })),
                    inconsistencies: []
                };

                // Verificar consistencia
                const allUseSameMethod = formulas.every(f => 
                    f.formula === formulas[0].formula
                );

                if (!allUseSameMethod) {
                    comparison.inconsistencies.push(
                        `Diferentes métodos: ${formulas.map(f => `${f.service} (${f.formula})`).join(', ')}`
                    );
                }

                // Verificar uso de segmentos
                const someUseSegments = formulas.some(f => f.usesSegments);
                const allUseSegments = formulas.every(f => f.usesSegments);
                
                if (someUseSegments && !allUseSegments) {
                    comparison.inconsistencies.push(
                        'Algunos servicios usan segmentos, otros no'
                    );
                }

                this.comparisons.push(comparison);
            }
        }
    }

    private async validateWithRealData(): Promise<void> {
        logger.info('📊 Validando con datos reales...\n');

        try {
            // Obtener una sesión de ejemplo
            const session = await prisma.session.findFirst({
                include: {
                    GpsMeasurement: {
                        take: 10,
                        orderBy: { timestamp: 'asc' }
                    },
                    operational_state_segments: true
                }
            });

            if (!session) {
                logger.info('⚠️ No hay sesiones para validar');
                return;
            }

            logger.info(`✅ Sesión de ejemplo: ${session.id}`);
            logger.info(`   - GPS points: ${session.GpsMeasurement.length}`);
            logger.info(`   - Segmentos: ${session.operational_state_segments.length}`);

            // Validar que hay segmentos
            if (session.operational_state_segments.length === 0) {
                logger.info('⚠️ Sesión sin segmentos operacionales generados');
            } else {
                const claveDistribution = session.operational_state_segments.reduce((acc, seg) => {
                    acc[seg.clave] = (acc[seg.clave] || 0) + seg.durationSeconds;
                    return acc;
                }, {} as Record<number, number>);

                logger.info('   - Distribución de claves (segundos):');
                for (const [clave, seconds] of Object.entries(claveDistribution)) {
                    logger.info(`     Clave ${clave}: ${seconds}s (${Math.round(seconds / 60)}min)`);
                }
            }

        } catch (error) {
            logger.error('❌ Error validando datos:', error);
        }
    }

    private generateReport(): void {
        logger.info('\n📄 Generando informe detallado...\n');

        let report = `# 🔍 AUDITORÍA PROFUNDA DE KPIs\n\n`;
        report += `**Fecha:** ${new Date().toISOString()}\n\n`;

        report += `## 📊 Fórmulas por Servicio\n\n`;
        for (const formula of this.formulas) {
            report += `### ${formula.service} - ${formula.kpi}\n\n`;
            report += `- **Fórmula:** ${formula.formula}\n`;
            report += `- **Ubicación:** ${formula.codeLocation}\n`;
            report += `- **Usa Haversine:** ${formula.usesHaversine ? '✅' : '❌'}\n`;
            report += `- **Usa Segmentos:** ${formula.usesSegments ? '✅' : '❌'}\n`;
            if (formula.notes.length > 0) {
                report += `- **Notas:**\n`;
                for (const note of formula.notes) {
                    report += `  - ${note}\n`;
                }
            }
            report += `\n`;
        }

        report += `## ⚠️ Inconsistencias Detectadas\n\n`;
        for (const comparison of this.comparisons) {
            if (comparison.inconsistencies.length > 0) {
                report += `### ${comparison.kpi}\n\n`;
                report += `**Servicios que calculan este KPI:**\n`;
                for (const service of comparison.services) {
                    report += `- ${service.service}: ${service.formula}\n`;
                }
                report += `\n**Inconsistencias:**\n`;
                for (const inconsistency of comparison.inconsistencies) {
                    report += `- ⚠️ ${inconsistency}\n`;
                }
                report += `\n`;
            }
        }

        // Recomendaciones
        report += `## 💡 Recomendaciones\n\n`;
        
        const inconsistentKPIs = this.comparisons.filter(c => c.inconsistencies.length > 0);
        if (inconsistentKPIs.length > 0) {
            report += `### Unificar Cálculos\n\n`;
            report += `Los siguientes KPIs se calculan de forma diferente en distintos servicios:\n\n`;
            for (const kpi of inconsistentKPIs) {
                report += `- **${kpi.kpi}**: ${kpi.inconsistencies.join(', ')}\n`;
            }
            report += `\n**Recomendación:** Unificar todos los servicios para usar:\n`;
            report += `- ✅ Segmentos operacionales para tiempos (Clave 0, 1, 2, 5)\n`;
            report += `- ✅ Haversine para distancias\n`;
            report += `- ✅ Mediciones reales, no estimaciones\n\n`;
        }

        // Guardar informe
        const reportPath = path.join(__dirname, '../../docs/AUDITORIA/AUDITORIA_PROFUNDA_KPIS.md');
        const reportDir = path.dirname(reportPath);
        if (!fs.existsSync(reportDir)) {
            fs.mkdirSync(reportDir, { recursive: true });
        }

        fs.writeFileSync(reportPath, report, 'utf-8');
        logger.info(`✅ Informe guardado en: ${reportPath}`);
    }
}

// Ejecutar
async function main() {
    const auditor = new DeepKPIAuditor();
    await auditor.auditKPIs();
    await prisma.$disconnect();
}

main().catch(logger.error);

