/**
 * TrainingPDFService — Genera PDF para sesiones de formación
 * Envuelve FormacionReportService con validación de sesión training
 */
import { prisma } from '../lib/prisma';
import { FormacionReportService, FormacionReportConfig } from './FormacionReportService';
import { logger } from '../utils/logger';

export async function generateSessionReport(
    sessionId: string,
    organizationId: string,
    format: 'pdf' | 'word' = 'pdf'
): Promise<{ filePath: string; size: number; fileName: string }> {
    const session = await prisma.session.findFirst({
        where: {
            id: sessionId,
            type: 'TRAINING',
            organizationId,
            trainingStatus: { not: 'INVALIDATED' },
        },
    });

    if (!session) {
        throw new Error('Sesión no encontrada o no válida para informe');
    }

    const config: FormacionReportConfig = {
        type: 'visor',
        sessionIds: [sessionId],
        format,
        organizationId,
        options: {
            includeMetrics: true,
            includeEvents: true,
            includeCharts: true,
            includeMaps: true,
            includeNarratives: true,
            includeAnalysis: true,
        },
    };

    const result = await FormacionReportService.generateReport(config);
    const ext = format === 'word' ? 'docx' : 'pdf';
    const fileName = result.filePath.split(/[/\\]/).pop() ?? `report-${sessionId}.${ext}`;
    logger.info('Training informe generado', { sessionId, fileName, format, size: result.size });
    return { filePath: result.filePath, size: result.size, fileName };
}

/** @deprecated Use generateSessionReport */
export async function generateSessionPDF(
    sessionId: string,
    organizationId: string
): Promise<{ filePath: string; size: number; fileName: string }> {
    return generateSessionReport(sessionId, organizationId, 'pdf');
}
