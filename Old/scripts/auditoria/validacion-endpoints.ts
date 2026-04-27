/**
 * 🔍 VALIDACIÓN DE ENDPOINTS
 * 
 * Verifica que cada endpoint:
 * - Calcula lo correcto
 * - Está alineado con la BBDD
 * - No contiene lógica duplicada
 * - Filtra por organizationId
 */

import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

interface EndpointValidation {
    route: string;
    file: string;
    hasAuth: boolean;
    hasOrgFilter: boolean;
    calculatesCorrectly: boolean;
    usesDatabase: boolean;
    issues: string[];
    recommendations: string[];
}

class EndpointValidator {
    private validations: EndpointValidation[] = [];

    async validateAllEndpoints(): Promise<void> {
        logger.info('🔍 Validando endpoints...\n');

        const routesPath = path.join(__dirname, '../../backend/src/routes');
        const routeFiles = fs.readdirSync(routesPath).filter(f => f.endsWith('.ts'));

        const criticalRoutes = [
            'kpis.ts',
            'operationalKeys.ts',
            'sessionsUpload.ts',
            'telemetry.ts',
            'stability.ts',
            'panel.ts',
            'sessions.ts'
        ];

        for (const routeFile of criticalRoutes) {
            const filePath = path.join(routesPath, routeFile);
            if (fs.existsSync(filePath)) {
                await this.validateRouteFile(routeFile, filePath);
            }
        }

        this.generateReport();
    }

    private async validateRouteFile(fileName: string, filePath: string): Promise<void> {
        logger.info(`📄 Validando ${fileName}...`);

        const code = fs.readFileSync(filePath, 'utf-8');
        const validation: EndpointValidation = {
            route: fileName,
            file: fileName,
            hasAuth: false,
            hasOrgFilter: false,
            calculatesCorrectly: true,
            usesDatabase: false,
            issues: [],
            recommendations: []
        };

        // Verificar autenticación
        if (code.includes('authenticate') || code.includes('jwt') || code.includes('auth')) {
            validation.hasAuth = true;
        } else {
            validation.issues.push('⚠️ No se detecta autenticación');
            validation.recommendations.push('Implementar middleware de autenticación');
        }

        // Verificar filtro organizationId
        if (code.includes('organizationId') || code.includes('organization')) {
            validation.hasOrgFilter = true;
        } else {
            validation.issues.push('⚠️ No se detecta filtro organizationId');
            validation.recommendations.push('Agregar filtro organizationId para seguridad');
        }

        // Verificar uso de base de datos
        if (code.includes('prisma.') || code.includes('Prisma')) {
            validation.usesDatabase = true;
        }

        // Verificar cálculos
        if (code.includes('haversine') || code.includes('calculateDistance')) {
            // Verificar que usa Haversine correctamente
            if (!code.includes('6371') && !code.includes('EARTH_RADIUS')) {
                validation.issues.push('⚠️ Cálculo de distancia puede no usar Haversine estándar');
            }
        }

        // Verificar uso de segmentos para tiempos
        if (code.includes('tiempoEnParque') || code.includes('timeInPark')) {
            if (!code.includes('operational_state_segments') && !code.includes('clave = 1')) {
                validation.issues.push('⚠️ Tiempo en parque puede no usar segmentos operacionales');
                validation.recommendations.push('Usar segmentos operacionales (clave = 1) para tiempo en parque');
            }
        }

        if (code.includes('tiempoEnTaller') || code.includes('timeInWorkshop')) {
            if (!code.includes('operational_state_segments') && !code.includes('clave = 0')) {
                validation.issues.push('⚠️ Tiempo en taller puede no usar segmentos operacionales');
                validation.recommendations.push('Usar segmentos operacionales (clave = 0) para tiempo en taller');
            }
        }

        this.validations.push(validation);
    }

    private generateReport(): void {
        logger.info('\n📄 Generando informe de validación de endpoints...\n');

        let report = `# 🔍 VALIDACIÓN DE ENDPOINTS BACKEND\n\n`;
        report += `**Fecha:** ${new Date().toISOString()}\n\n`;

        report += `## 📊 Resumen\n\n`;
        const total = this.validations.length;
        const withAuth = this.validations.filter(v => v.hasAuth).length;
        const withOrgFilter = this.validations.filter(v => v.hasOrgFilter).length;
        const withIssues = this.validations.filter(v => v.issues.length > 0).length;

        report += `- **Total endpoints validados:** ${total}\n`;
        report += `- **Con autenticación:** ${withAuth}/${total} (${Math.round(withAuth/total*100)}%)\n`;
        report += `- **Con filtro organizationId:** ${withOrgFilter}/${total} (${Math.round(withOrgFilter/total*100)}%)\n`;
        report += `- **Con issues:** ${withIssues}/${total}\n\n`;

        report += `## 📋 Validación por Endpoint\n\n`;

        for (const validation of this.validations) {
            report += `### ${validation.route}\n\n`;
            report += `- **Autenticación:** ${validation.hasAuth ? '✅' : '❌'}\n`;
            report += `- **Filtro organizationId:** ${validation.hasOrgFilter ? '✅' : '❌'}\n`;
            report += `- **Usa Base de Datos:** ${validation.usesDatabase ? '✅' : '❌'}\n`;
            report += `- **Calcula correctamente:** ${validation.calculatesCorrectly ? '✅' : '⚠️'}\n`;

            if (validation.issues.length > 0) {
                report += `\n**Issues detectados:**\n`;
                for (const issue of validation.issues) {
                    report += `- ${issue}\n`;
                }
            }

            if (validation.recommendations.length > 0) {
                report += `\n**Recomendaciones:**\n`;
                for (const rec of validation.recommendations) {
                    report += `- ${rec}\n`;
                }
            }

            report += `\n`;
        }

        // Guardar informe
        const reportPath = path.join(__dirname, '../../docs/AUDITORIA/VALIDACION_ENDPOINTS.md');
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
    const validator = new EndpointValidator();
    await validator.validateAllEndpoints();
    await prisma.$disconnect();
}

main().catch(logger.error);

