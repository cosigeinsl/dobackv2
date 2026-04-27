import { PrismaClient } from '@prisma/client';
import path from 'path';
import { prisma } from '../lib/prisma';
import { DailyProcessingService } from '../services/DailyProcessingService';
import { logger } from '../utils/logger';

let dailyProcessingService: DailyProcessingService | null = null;

/**
 * Inicializa el servicio de procesamiento diario para todas las organizaciones
 */
export async function initDailyProcessingService(): Promise<void> {
    try {
        logger.info('Iniciando servicio de procesamiento diario automático');

        const organizations = await prisma.organization.findMany({
            where: {}
        });

        if (organizations.length === 0) {
            logger.warn('No se encontraron organizaciones para configurar procesamiento diario');
            return;
        }

        logger.info(`Configurando procesamiento diario para ${organizations.length} organizaciones`);

        const mainOrganization = organizations.find(org =>
            org.name.toLowerCase().includes('madrid') ||
            org.name.toLowerCase().includes('cmadrid')
        );

        if (!mainOrganization) {
            logger.warn('No se encontró la organización principal (CMadrid)');
            return;
        }

        const config = {
            baseDataPath: path.join(process.cwd(), 'backend/data/datosDoback/CMadrid'),
            organizationId: mainOrganization.id,
            scheduleTime: '0 2 * * *',
            enabled: true
        };

        dailyProcessingService = new DailyProcessingService(config);
        dailyProcessingService.start();

        logger.info('Servicio de procesamiento diario iniciado correctamente', {
            organizationId: mainOrganization.id,
            organizationName: mainOrganization.name,
            schedule: config.scheduleTime,
            basePath: config.baseDataPath
        });
    } catch (error) {
        logger.error('Error iniciando servicio de procesamiento diario', error);
        throw error;
    }
}

export async function stopDailyProcessingService(): Promise<void> {
    try {
        if (dailyProcessingService) {
            dailyProcessingService.stop();
            dailyProcessingService = null;
            logger.info('Servicio de procesamiento diario detenido');
        }
    } catch (error) {
        logger.error('Error deteniendo servicio de procesamiento diario', error);
    }
}

export function getDailyProcessingServiceStatus(): {
    isRunning: boolean;
    service: DailyProcessingService | null;
} {
    return {
        isRunning: dailyProcessingService?.getStatus().isRunning || false,
        service: dailyProcessingService
    };
}

export async function runManualDailyProcessing(targetDate?: string): Promise<unknown> {
    if (!dailyProcessingService) {
        throw new Error('Servicio de procesamiento diario no está inicializado');
    }
    const date = targetDate || new Date().toISOString().split('T')[0].replace(/-/g, '');
    return await dailyProcessingService.processSpecificDate(date);
}

export async function getRecentProcessingReports(limit: number = 10): Promise<unknown[]> {
    if (!dailyProcessingService) {
        throw new Error('Servicio de procesamiento diario no está inicializado');
    }
    return await dailyProcessingService.getRecentReports(limit);
}
