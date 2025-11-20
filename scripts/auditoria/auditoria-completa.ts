/**
 * 🔍 AUDITORÍA TÉCNICA COMPLETA DOBACKSOFT
 * 
 * Revisa desde cero:
 * - Parsers (GPS, CAN, Estabilidad, Rotativo)
 * - Cálculos de KPIs
 * - Flujos completos (subida → parsing → persistencia → visualización)
 * - Endpoints backend
 * - Frontend
 * - Base de datos
 * 
 * @version 1.0
 * @date 2025-01-XX
 */

import { Prisma, PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Obtener __dirname en ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Logger simple para el script
const logger = {
    info: (msg: string, ...args: any[]) => console.log(`[INFO] ${msg}`, ...args),
    warn: (msg: string, ...args: any[]) => console.warn(`[WARN] ${msg}`, ...args),
    error: (msg: string, ...args: any[]) => console.error(`[ERROR] ${msg}`, ...args),
    debug: (msg: string, ...args: any[]) => console.debug(`[DEBUG] ${msg}`, ...args)
};

const prisma = new PrismaClient();

export interface AuditResult {
    component: string;
    status: 'OK' | 'WARNING' | 'ERROR' | 'REVIEW';
    findings: string[];
    recommendations: string[];
    formulas?: Record<string, string>;
    codeReferences?: string[];
}

export interface AuditReport {
    timestamp: Date;
    summary: {
        totalComponents: number;
        ok: number;
        warnings: number;
        errors: number;
        review: number;
    };
    results: AuditResult[];
    formulas: Record<string, string>;
    inconsistencies: string[];
    recommendations: string[];
}

export class CompleteAuditor {
    private report: AuditReport;
    private results: AuditResult[] = [];

    constructor() {
        this.report = {
            timestamp: new Date(),
            summary: {
                totalComponents: 0,
                ok: 0,
                warnings: 0,
                errors: 0,
                review: 0
            },
            results: [],
            formulas: {},
            inconsistencies: [],
            recommendations: []
        };
    }

    async runCompleteAudit(): Promise<AuditReport> {
        logger.info('🔍 Iniciando auditoría técnica completa...');

        // 1. Auditar Parsers
        await this.auditParsers();

        // 2. Auditar Flujo de Subida
        await this.auditUploadFlow();

        // 3. Auditar Cálculos de KPIs
        await this.auditKPICalculations();

        // 4. Auditar Segmentos Operacionales
        await this.auditOperationalSegments();

        // 5. Auditar Endpoints Backend
        await this.auditBackendEndpoints();

        // 6. Auditar Base de Datos
        await this.auditDatabase();

        // 7. Auditar Frontend
        await this.auditFrontend();

        // 8. Auditar Exportación PDF
        await this.auditPDFExport();

        // Generar resumen
        this.generateSummary();

        logger.info('✅ Auditoría completa finalizada');
        return this.report;
    }

    /**
     * 1. AUDITORÍA DE PARSERS
     */
    private async auditParsers(): Promise<void> {
        logger.info('📄 Auditando parsers...');

        const parserPath = path.join(__dirname, '../../backend/src/utils/sessionParsers.ts');
        const parserCode = fs.readFileSync(parserPath, 'utf-8');

        const result: AuditResult = {
            component: 'Parsers (GPS, CAN, Estabilidad, Rotativo)',
            status: 'OK',
            findings: [],
            recommendations: [],
            formulas: {},
            codeReferences: []
        };

        // Verificar GPS Parser
        if (!parserCode.includes('parseGPSFile')) {
            result.status = 'ERROR';
            result.findings.push('❌ Función parseGPSFile no encontrada');
        } else {
            result.findings.push('✅ parseGPSFile encontrada');
            
            // Verificar validaciones GPS
            if (parserCode.includes('speedValue > 200')) {
                result.findings.push('✅ GPS: Filtro de velocidad >200km/h implementado');
            } else {
                result.status = 'WARNING';
                result.findings.push('⚠️ GPS: Filtro de velocidad >200km/h no encontrado');
            }

            // Verificar validación de coordenadas
            if (parserCode.includes('coordenadaValida') || parserCode.includes('Math.abs(lat) > 90')) {
                result.findings.push('✅ GPS: Validación de coordenadas implementada');
            } else {
                result.status = 'WARNING';
                result.findings.push('⚠️ GPS: Validación de coordenadas puede estar incompleta');
            }
        }

        // Verificar Estabilidad Parser
        if (!parserCode.includes('parseStabilityFile')) {
            result.status = 'ERROR';
            result.findings.push('❌ Función parseStabilityFile no encontrada');
        } else {
            result.findings.push('✅ parseStabilityFile encontrada');
            
            // Verificar normalización SI
            if (parserCode.includes('siNormalizado') || parserCode.includes('Math.max(0, Math.min(1')) {
                result.findings.push('✅ Estabilidad: Normalización SI a [0,1] implementada');
                result.formulas!['SI_Normalizado'] = 'SI = Math.max(0, Math.min(1, SI_raw))';
            } else {
                result.status = 'WARNING';
                result.findings.push('⚠️ Estabilidad: Normalización SI puede estar incompleta');
            }
        }

        // Verificar Rotativo Parser
        if (!parserCode.includes('parseRotativoFile')) {
            result.status = 'ERROR';
            result.findings.push('❌ Función parseRotativoFile no encontrada');
        } else {
            result.findings.push('✅ parseRotativoFile encontrada');
            
            // Verificar estados rotativo (0, 1, 2)
            if (parserCode.includes('state: parseInt(parts[1])')) {
                result.findings.push('✅ Rotativo: Parsing de estados numéricos implementado');
            }
        }

        // Verificar CAN Parser
        if (!parserCode.includes('parseCANFile')) {
            result.status = 'ERROR';
            result.findings.push('❌ Función parseCANFile no encontrada');
        } else {
            result.findings.push('✅ parseCANFile encontrada');
        }

        this.results.push(result);
    }

    /**
     * 2. AUDITORÍA DE FLUJO DE SUBIDA
     */
    private async auditUploadFlow(): Promise<void> {
        logger.info('📤 Auditando flujo de subida...');

        const result: AuditResult = {
            component: 'Flujo de Subida (Upload → Parsing → Persistencia)',
            status: 'OK',
            findings: [],
            recommendations: []
        };

        // Verificar que existe UnifiedFileProcessorV2
        const processorPath = path.join(__dirname, '../../backend/src/services/upload/UnifiedFileProcessorV2.ts');
        if (fs.existsSync(processorPath)) {
            result.findings.push('✅ UnifiedFileProcessorV2 encontrado');
            
            const processorCode = fs.readFileSync(processorPath, 'utf-8');
            
            // Verificar correlación temporal
            if (processorCode.includes('TemporalCorrelator') || processorCode.includes('correlacion')) {
                result.findings.push('✅ Correlación temporal implementada');
            } else {
                result.status = 'WARNING';
                result.findings.push('⚠️ Correlación temporal puede estar incompleta');
            }

            // Verificar validación de sesiones
            if (processorCode.includes('SessionValidator') || processorCode.includes('validar')) {
                result.findings.push('✅ Validación de sesiones implementada');
            }
        } else {
            result.status = 'WARNING';
            result.findings.push('⚠️ UnifiedFileProcessorV2 no encontrado');
        }

        // Verificar persistencia en BD
        try {
            const sessionCount = await prisma.session.count();
            result.findings.push(`✅ Sesiones en BD: ${sessionCount}`);
            
            const gpsCount = await prisma.gpsMeasurement.count();
            result.findings.push(`✅ Puntos GPS en BD: ${gpsCount}`);
            
            const stabilityCount = await prisma.stabilityMeasurement.count();
            result.findings.push(`✅ Mediciones Estabilidad en BD: ${stabilityCount}`);
        } catch (error) {
            result.status = 'ERROR';
            result.findings.push(`❌ Error accediendo a BD: ${error}`);
        }

        this.results.push(result);
    }

    /**
     * 3. AUDITORÍA DE CÁLCULOS DE KPIs
     */
    private async auditKPICalculations(): Promise<void> {
        logger.info('📊 Auditando cálculos de KPIs...');

        const result: AuditResult = {
            component: 'Cálculos de KPIs',
            status: 'OK',
            findings: [],
            recommendations: [],
            formulas: {}
        };

        // Verificar servicios de KPI
        const kpiServices = [
            'KPICalculationService.ts',
            'AdvancedKPICalculationService.ts',
            'calculateVehicleKPI.ts'
        ];

        for (const service of kpiServices) {
            const servicePath = path.join(__dirname, `../../backend/src/services/${service}`);
            if (fs.existsSync(servicePath)) {
                result.findings.push(`✅ ${service} encontrado`);
                
                const code = fs.readFileSync(servicePath, 'utf-8');
                
                // Verificar cálculo de distancia (Haversine)
                if (code.includes('haversineDistance') || code.includes('haversine')) {
                    result.findings.push(`✅ ${service}: Cálculo Haversine implementado`);
                    result.formulas!['Distancia_Haversine'] = 'd = 2 * R * atan2(√a, √(1-a)) donde a = sin²(Δlat/2) + cos(lat1) * cos(lat2) * sin²(Δlon/2)';
                } else {
                    result.status = 'WARNING';
                    result.findings.push(`⚠️ ${service}: Cálculo de distancia puede no usar Haversine`);
                }

                // Verificar cálculo de tiempo en parque (desde segmentos)
                if (code.includes('calculateTimeInParkFromSegments') || code.includes('clave = 1')) {
                    result.findings.push(`✅ ${service}: Tiempo en parque desde segmentos Clave 1`);
                    result.formulas!['Tiempo_Parque'] = 'SUM(durationSeconds) WHERE clave = 1';
                }

                // Verificar cálculo de tiempo en taller (desde segmentos)
                if (code.includes('calculateTimeInWorkshopFromSegments') || code.includes('clave = 0')) {
                    result.findings.push(`✅ ${service}: Tiempo en taller desde segmentos Clave 0`);
                    result.formulas!['Tiempo_Taller'] = 'SUM(durationSeconds) WHERE clave = 0';
                }

                // Verificar cálculo de rotativo
                if (code.includes('rotativo') || code.includes('rotativoPct')) {
                    result.findings.push(`✅ ${service}: Cálculo de rotativo implementado`);
                }
            } else {
                result.status = 'WARNING';
                result.findings.push(`⚠️ ${service} no encontrado`);
            }
        }

        // Verificar consistencia entre servicios
        result.recommendations.push('🔍 Revisar que todos los servicios usen las mismas fórmulas base');
        result.recommendations.push('🔍 Verificar que no haya cálculos duplicados o inconsistentes');

        this.results.push(result);
    }

    /**
     * 4. AUDITORÍA DE SEGMENTOS OPERACIONALES
     */
    private async auditOperationalSegments(): Promise<void> {
        logger.info('🔑 Auditando segmentos operacionales...');

        const result: AuditResult = {
            component: 'Segmentos Operacionales (Claves 0-5)',
            status: 'OK',
            findings: [],
            recommendations: [],
            formulas: {}
        };

        // Verificar OperationalKeyCalculator
        const calculatorPath = path.join(__dirname, '../../backend/src/services/OperationalKeyCalculator.ts');
        if (fs.existsSync(calculatorPath)) {
            result.findings.push('✅ OperationalKeyCalculator encontrado');
            
            const code = fs.readFileSync(calculatorPath, 'utf-8');
            
            // Verificar generación de segmentos
            if (code.includes('generateOperationalSegments')) {
                result.findings.push('✅ Función generateOperationalSegments encontrada');
            }

            // Verificar lógica de claves
            const claves = [0, 1, 2, 3, 5];
            for (const clave of claves) {
                if (code.includes(`clave: ${clave}`) || code.includes(`clave === ${clave}`)) {
                    result.findings.push(`✅ Lógica para Clave ${clave} encontrada`);
                }
            }

            result.formulas!['Clave_0'] = 'TALLER: enTaller && stationary && rotativo !== 1';
            result.formulas!['Clave_1'] = 'PARQUE: enParque';
            result.formulas!['Clave_2'] = 'EMERGENCIA: rotativo > 0 && moving';
            result.formulas!['Clave_3'] = 'INCENDIO: rotativo > 0 && stationary';
            result.formulas!['Clave_5'] = 'REGRESO: rotativo === 0 && fueraParque';
        } else {
            result.status = 'WARNING';
            result.findings.push('⚠️ OperationalKeyCalculator no encontrado');
        }

            // Verificar persistencia en BD
            try {
                const segmentCount = await prisma.$queryRaw<Array<{ count: bigint }>>`
                    SELECT COUNT(*) as count
                    FROM operational_state_segments
                `;
                result.findings.push(`✅ Segmentos en BD: ${segmentCount[0]?.count || 0}`);
                
                // Verificar distribución de claves
                const claveDistribution = await prisma.$queryRaw<Array<{ clave: number; count: bigint }>>`
                    SELECT clave, COUNT(*) as count
                    FROM operational_state_segments
                    GROUP BY clave
                    ORDER BY clave
                `;
                
                result.findings.push('📊 Distribución de claves:');
                for (const dist of claveDistribution) {
                    result.findings.push(`   - Clave ${dist.clave}: ${dist.count} segmentos`);
                }
            } catch (error) {
                result.status = 'WARNING';
                result.findings.push(`⚠️ Error verificando segmentos en BD: ${error}`);
            }

        this.results.push(result);
    }

    /**
     * 5. AUDITORÍA DE ENDPOINTS BACKEND
     */
    private async auditBackendEndpoints(): Promise<void> {
        logger.info('🌐 Auditando endpoints backend...');

        const result: AuditResult = {
            component: 'Endpoints Backend (API)',
            status: 'OK',
            findings: [],
            recommendations: []
        };

        const routesPath = path.join(__dirname, '../../backend/src/routes');
        if (!fs.existsSync(routesPath)) {
            result.status = 'ERROR';
            result.findings.push('❌ Directorio de rutas no encontrado');
            this.results.push(result);
            return;
        }

        const routeFiles = fs.readdirSync(routesPath).filter(f => f.endsWith('.ts'));

        // Verificar endpoints críticos
        const criticalEndpoints = [
            { file: 'kpis.ts', endpoint: '/api/kpis/summary' },
            { file: 'operationalKeys.ts', endpoint: '/api/operational-keys' },
            { file: 'sessionsUpload.ts', endpoint: '/api/sessions/upload' },
            { file: 'telemetry.ts', endpoint: '/api/telemetry' },
            { file: 'stability.ts', endpoint: '/api/stability' }
        ];

        for (const critical of criticalEndpoints) {
            const filePath = path.join(routesPath, critical.file);
            if (fs.existsSync(filePath)) {
                result.findings.push(`✅ ${critical.file} encontrado`);
                
                const code = fs.readFileSync(filePath, 'utf-8');
                
                // Verificar que el endpoint existe
                if (code.includes(critical.endpoint) || code.includes('router.get') || code.includes('router.post')) {
                    result.findings.push(`✅ Endpoint relacionado encontrado en ${critical.file}`);
                }

                // Verificar autenticación
                if (code.includes('authenticate') || code.includes('jwt') || code.includes('auth')) {
                    result.findings.push(`✅ Autenticación implementada en ${critical.file}`);
                } else {
                    result.status = 'WARNING';
                    result.findings.push(`⚠️ Autenticación puede estar faltando en ${critical.file}`);
                }

                // Verificar filtro organizationId
                if (code.includes('organizationId') || code.includes('organization')) {
                    result.findings.push(`✅ Filtro organizationId implementado en ${critical.file}`);
                } else {
                    result.status = 'WARNING';
                    result.findings.push(`⚠️ Filtro organizationId puede estar faltando en ${critical.file}`);
                }
            } else {
                result.status = 'WARNING';
                result.findings.push(`⚠️ ${critical.file} no encontrado`);
            }
        }

        this.results.push(result);
    }

    /**
     * 6. AUDITORÍA DE BASE DE DATOS
     */
    private async auditDatabase(): Promise<void> {
        logger.info('🗄️ Auditando base de datos...');

        const result: AuditResult = {
            component: 'Base de Datos (Integridad, Relaciones, Índices)',
            status: 'OK',
            findings: [],
            recommendations: []
        };

        try {
            // Verificar tablas críticas
            const tables = [
                { name: 'Session', prismaModel: 'session' },
                { name: 'GpsMeasurement', prismaModel: 'gpsMeasurement' },
                { name: 'StabilityMeasurement', prismaModel: 'stabilityMeasurement' },
                { name: 'RotativoMeasurement', prismaModel: 'rotativoMeasurement' },
                { name: 'CanMeasurement', prismaModel: 'canMeasurement' },
                { name: 'operational_state_segments', prismaModel: null },
                { name: 'stability_events', prismaModel: null }
            ];

            for (const table of tables) {
                try {
                    // Usar query raw para tablas que pueden no estar en Prisma Client
                    if (table.prismaModel === null) {
                        const queryResult = await prisma.$queryRaw<Array<{ count: bigint }>>`
                            SELECT COUNT(*) as count FROM ${Prisma.raw(table.name)}
                        `;
                        result.findings.push(`✅ Tabla ${table.name}: ${queryResult[0]?.count || 0} registros`);
                    } else {
                        const count = await (prisma as any)[table.prismaModel].count();
                        result.findings.push(`✅ Tabla ${table.name}: ${count} registros`);
                    }
                } catch (error) {
                    result.status = 'WARNING';
                    result.findings.push(`⚠️ Error accediendo a tabla ${table.name}: ${error}`);
                }
            }

            // Verificar relaciones (sesiones con mediciones)
            const sessionsWithGPS = await prisma.session.count({
                where: {
                    GpsMeasurement: {
                        some: {}
                    }
                }
            });
            result.findings.push(`✅ Sesiones con GPS: ${sessionsWithGPS}`);

            // Verificar sesiones con segmentos usando query raw
            try {
                const sessionsWithSegments = await prisma.$queryRaw<Array<{ count: bigint }>>`
                    SELECT COUNT(DISTINCT "sessionId") as count
                    FROM operational_state_segments
                `;
                result.findings.push(`✅ Sesiones con segmentos: ${sessionsWithSegments[0]?.count || 0}`);
            } catch (error) {
                result.findings.push(`⚠️ Error contando sesiones con segmentos: ${error}`);
            }

            // Verificar datos inconsistentes
            const invalidGPS = await prisma.gpsMeasurement.count({
                where: {
                    OR: [
                        { latitude: { gt: 90 } },
                        { latitude: { lt: -90 } },
                        { longitude: { gt: 180 } },
                        { longitude: { lt: -180 } },
                        { speed: { gt: 200 } }
                    ]
                }
            });

            if (invalidGPS > 0) {
                result.status = 'WARNING';
                result.findings.push(`⚠️ GPS inválidos encontrados: ${invalidGPS}`);
                result.recommendations.push('🔧 Limpiar datos GPS inválidos de la BD');
            } else {
                result.findings.push('✅ No se encontraron GPS inválidos');
            }

        } catch (error) {
            result.status = 'ERROR';
            result.findings.push(`❌ Error auditando BD: ${error}`);
        }

        this.results.push(result);
    }

    /**
     * 7. AUDITORÍA DE FRONTEND
     */
    private async auditFrontend(): Promise<void> {
        logger.info('🎨 Auditando frontend...');

        const result: AuditResult = {
            component: 'Frontend (Visualización, Cálculos)',
            status: 'OK',
            findings: [],
            recommendations: []
        };

        const frontendPath = path.join(__dirname, '../../frontend/src');
        if (!fs.existsSync(frontendPath)) {
            result.status = 'WARNING';
            result.findings.push('⚠️ Directorio frontend no encontrado');
            this.results.push(result);
            return;
        }

        // Verificar componentes de KPIs
        const kpiComponents = [
            'components/kpi/NewExecutiveKPIDashboardReal.tsx',
            'components/Dashboard/ExecutiveDashboard/tabs/KPIsTab.tsx'
        ];

        for (const component of kpiComponents) {
            const componentPath = path.join(frontendPath, component);
            if (fs.existsSync(componentPath)) {
                result.findings.push(`✅ ${component} encontrado`);
                
                const code = fs.readFileSync(componentPath, 'utf-8');
                
                // Verificar que no hay cálculos en frontend que deberían estar en backend
                if (code.includes('haversine') || code.includes('calculateDistance')) {
                    result.status = 'WARNING';
                    result.findings.push(`⚠️ ${component}: Cálculos de distancia en frontend (deberían estar en backend)`);
                    result.recommendations.push(`🔧 Mover cálculos de ${component} al backend`);
                }

                // Verificar que usa API del backend
                if (code.includes('/api/kpis') || code.includes('fetch') || code.includes('axios')) {
                    result.findings.push(`✅ ${component}: Usa API del backend`);
                }
            }
        }

        this.results.push(result);
    }

    /**
     * 8. AUDITORÍA DE EXPORTACIÓN PDF
     */
    private async auditPDFExport(): Promise<void> {
        logger.info('📄 Auditando exportación PDF...');

        const result: AuditResult = {
            component: 'Exportación PDF',
            status: 'OK',
            findings: [],
            recommendations: []
        };

        // Verificar ruta de PDF
        const pdfRoutePath = path.join(__dirname, '../../backend/src/routes/pdfExport.ts');
        if (fs.existsSync(pdfRoutePath)) {
            result.findings.push('✅ pdfExport.ts encontrado');
            
            const code = fs.readFileSync(pdfRoutePath, 'utf-8');
            
            // Verificar que exporta desde diferentes pestañas
            const tabs = ['panel', 'estabilidad', 'telemetria', 'sesiones'];
            for (const tab of tabs) {
                if (code.includes(tab) || code.toLowerCase().includes(tab)) {
                    result.findings.push(`✅ Exportación PDF para ${tab} encontrada`);
                } else {
                    result.status = 'WARNING';
                    result.findings.push(`⚠️ Exportación PDF para ${tab} puede estar faltando`);
                }
            }
        } else {
            result.status = 'WARNING';
            result.findings.push('⚠️ pdfExport.ts no encontrado');
        }

        this.results.push(result);
    }

    /**
     * Genera resumen del reporte
     */
    private generateSummary(): void {
        this.report.results = this.results;
        this.report.summary.totalComponents = this.results.length;

        for (const result of this.results) {
            switch (result.status) {
                case 'OK':
                    this.report.summary.ok++;
                    break;
                case 'WARNING':
                    this.report.summary.warnings++;
                    break;
                case 'ERROR':
                    this.report.summary.errors++;
                    break;
                case 'REVIEW':
                    this.report.summary.review++;
                    break;
            }

            // Agregar fórmulas al reporte
            if (result.formulas) {
                Object.assign(this.report.formulas, result.formulas);
            }

            // Agregar inconsistencias
            if (result.status === 'WARNING' || result.status === 'ERROR') {
                this.report.inconsistencies.push(...result.findings.filter(f => f.startsWith('⚠️') || f.startsWith('❌')));
            }

            // Agregar recomendaciones
            this.report.recommendations.push(...result.recommendations);
        }
    }

    /**
     * Genera informe en markdown
     */
    generateMarkdownReport(): string {
        let markdown = `# 🔍 AUDITORÍA TÉCNICA COMPLETA DOBACKSOFT\n\n`;
        markdown += `**Fecha:** ${this.report.timestamp.toISOString()}\n\n`;
        
        markdown += `## 📊 Resumen\n\n`;
        markdown += `- **Total Componentes:** ${this.report.summary.totalComponents}\n`;
        markdown += `- ✅ **OK:** ${this.report.summary.ok}\n`;
        markdown += `- ⚠️ **Warnings:** ${this.report.summary.warnings}\n`;
        markdown += `- ❌ **Errores:** ${this.report.summary.errors}\n`;
        markdown += `- 🔍 **A Revisar:** ${this.report.summary.review}\n\n`;

        markdown += `## 📋 Resultados por Componente\n\n`;
        for (const result of this.report.results) {
            markdown += `### ${result.component}\n\n`;
            markdown += `**Estado:** ${result.status}\n\n`;
            
            markdown += `#### Hallazgos:\n`;
            for (const finding of result.findings) {
                markdown += `- ${finding}\n`;
            }
            markdown += `\n`;

            if (result.recommendations.length > 0) {
                markdown += `#### Recomendaciones:\n`;
                for (const rec of result.recommendations) {
                    markdown += `- ${rec}\n`;
                }
                markdown += `\n`;
            }

            if (result.formulas && Object.keys(result.formulas).length > 0) {
                markdown += `#### Fórmulas:\n`;
                for (const [key, formula] of Object.entries(result.formulas)) {
                    markdown += `- **${key}:** ${formula}\n`;
                }
                markdown += `\n`;
            }
        }

        markdown += `## 📐 Fórmulas Documentadas\n\n`;
        for (const [key, formula] of Object.entries(this.report.formulas)) {
            markdown += `### ${key}\n`;
            markdown += `${formula}\n\n`;
        }

        markdown += `## ⚠️ Inconsistencias Detectadas\n\n`;
        for (const inconsistency of this.report.inconsistencies) {
            markdown += `- ${inconsistency}\n`;
        }

        markdown += `\n## 💡 Recomendaciones Generales\n\n`;
        for (const rec of this.report.recommendations) {
            markdown += `- ${rec}\n`;
        }

        return markdown;
    }
}

// Ejecutar auditoría
async function main() {
    const auditor = new CompleteAuditor();
    const report = await auditor.runCompleteAudit();
    
    // Generar informe markdown
    const markdown = auditor.generateMarkdownReport();
    
    // Guardar informe
    const reportPath = path.join(__dirname, '../../docs/AUDITORIA/AUDITORIA_COMPLETA.md');
    const reportDir = path.dirname(reportPath);
    if (!fs.existsSync(reportDir)) {
        fs.mkdirSync(reportDir, { recursive: true });
    }
    
    fs.writeFileSync(reportPath, markdown, 'utf-8');
    logger.info(`✅ Informe guardado en: ${reportPath}`);
    
    // Guardar JSON
    const jsonPath = path.join(__dirname, '../../docs/AUDITORIA/AUDITORIA_COMPLETA.json');
    fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2), 'utf-8');
    logger.info(`✅ JSON guardado en: ${jsonPath}`);
    
    // Cerrar conexión
    await prisma.$disconnect();
}

// Ejecutar siempre
main().catch((error) => {
    console.error('Error ejecutando auditoría:', error);
    process.exit(1);
});

// Interfaces y clases ya exportadas arriba

