"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.initDailyProcessingService = initDailyProcessingService;
exports.stopDailyProcessingService = stopDailyProcessingService;
exports.getDailyProcessingServiceStatus = getDailyProcessingServiceStatus;
exports.runManualDailyProcessing = runManualDailyProcessing;
exports.getRecentProcessingReports = getRecentProcessingReports;
const client_1 = require("@prisma/client");
const path_1 = __importDefault(require("path"));
const DailyProcessingService_1 = require("../src/services/DailyProcessingService");
const logger_1 = require("../src/utils/logger");
const prisma = new client_1.PrismaClient();
let dailyProcessingService = null;
/**
 * Inicializa el servicio de procesamiento diario para todas las organizaciones
 */
async function initDailyProcessingService() {
    try {
        logger_1.logger.info('🚀 Iniciando servicio de procesamiento diario automático');
        // Obtener todas las organizaciones activas
        const organizations = await prisma.organization.findMany({
            where: {
            // Agregar filtro de organizaciones activas si existe
            }
        });
        if (organizations.length === 0) {
            logger_1.logger.warn('No se encontraron organizaciones para configurar procesamiento diario');
            return;
        }
        logger_1.logger.info(`📋 Configurando procesamiento diario para ${organizations.length} organizaciones`);
        // Por ahora, configuramos solo para CMadrid (organización principal)
        // En el futuro se puede expandir para múltiples organizaciones
        const mainOrganization = organizations.find(org => org.name.toLowerCase().includes('madrid') ||
            org.name.toLowerCase().includes('cmadrid'));
        if (!mainOrganization) {
            logger_1.logger.warn('No se encontró la organización principal (CMadrid)');
            return;
        }
        // Configurar servicio de procesamiento diario
        const config = {
            baseDataPath: path_1.default.join(process.cwd(), 'backend/data/datosDoback/CMadrid'),
            organizationId: mainOrganization.id,
            scheduleTime: '0 2 * * *', // 2:00 AM todos los días
            enabled: true
        };
        dailyProcessingService = new DailyProcessingService_1.DailyProcessingService(config);
        dailyProcessingService.start();
        logger_1.logger.info('✅ Servicio de procesamiento diario iniciado correctamente', {
            organizationId: mainOrganization.id,
            organizationName: mainOrganization.name,
            schedule: config.scheduleTime,
            basePath: config.baseDataPath
        });
    }
    catch (error) {
        logger_1.logger.error('Error iniciando servicio de procesamiento diario:', error);
        throw error;
    }
}
/**
 * Detiene el servicio de procesamiento diario
 */
async function stopDailyProcessingService() {
    try {
        if (dailyProcessingService) {
            dailyProcessingService.stop();
            dailyProcessingService = null;
            logger_1.logger.info('🛑 Servicio de procesamiento diario detenido');
        }
    }
    catch (error) {
        logger_1.logger.error('Error deteniendo servicio de procesamiento diario:', error);
    }
}
/**
 * Obtiene el estado del servicio de procesamiento diario
 */
function getDailyProcessingServiceStatus() {
    return {
        isRunning: dailyProcessingService?.getStatus().isRunning || false,
        service: dailyProcessingService
    };
}
/**
 * Ejecuta procesamiento manual para una fecha específica
 */
async function runManualDailyProcessing(targetDate) {
    if (!dailyProcessingService) {
        throw new Error('Servicio de procesamiento diario no está inicializado');
    }
    const date = targetDate || new Date().toISOString().split('T')[0].replace(/-/g, '');
    return await dailyProcessingService.processSpecificDate(date);
}
/**
 * Obtiene los reportes de procesamiento recientes
 */
async function getRecentProcessingReports(limit = 10) {
    if (!dailyProcessingService) {
        throw new Error('Servicio de procesamiento diario no está inicializado');
    }
    return await dailyProcessingService.getRecentReports(limit);
}
//# sourceMappingURL=init-daily-processing.js.map