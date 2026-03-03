/**
 * Training Admin Upload - Subida manual de archivos para test.
 * Usa organizationId del token Training y delega a UnifiedFileProcessorV2.
 */
import { randomUUID } from 'crypto';
import { Request, Response } from 'express';
import { prisma } from '../../lib/prisma';
import { logger } from '../../utils/logger';
import { unifiedFileProcessorV2 } from '../../services/upload/UnifiedFileProcessorV2';
import { UploadPostProcessor } from '../../services/upload/UploadPostProcessor';

interface FileInfo {
    originalname: string;
    buffer: Buffer;
    mimetype: string;
    size: number;
}

export async function uploadFiles(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) {
            return res.status(401).json({ success: false, error: 'No autenticado' });
        }

        const files = req.files as Record<string, FileInfo[]>;
        if (!files || Object.keys(files).length === 0) {
            return res.status(400).json({ success: false, error: 'No se encontraron archivos para subir' });
        }

        const adminUser = await prisma.user.findFirst({
            where: { organizationId: orgId, role: 'ADMIN' },
            select: { id: true },
        });
        if (!adminUser) {
            return res.status(400).json({
                success: false,
                error: 'No se encontró usuario ADMIN para esta organización. Configure un admin en la app principal.',
            });
        }

        const archivosParaProcesar: Array<{ nombre: string; buffer: Buffer }> = [];
        for (const fileList of Object.values(files)) {
            for (const file of fileList) {
                archivosParaProcesar.push({ nombre: file.originalname, buffer: file.buffer });
            }
        }

        logger.info('Training admin upload', { orgId, files: archivosParaProcesar.length });

        const resultado = await unifiedFileProcessorV2.procesarArchivos(
            archivosParaProcesar,
            orgId,
            adminUser.id,
            { trainingMode: true }
        );

        if (resultado.sessionIds && resultado.sessionIds.length > 0) {
            try {
                await UploadPostProcessor.process(resultado.sessionIds);
                try {
                    const { processSessionsWithAdvancedViolations } = await import('../../services/SpeedViolationPostProcessor');
                    await processSessionsWithAdvancedViolations(resultado.sessionIds);
                } catch (_) {}
            } catch (postErr: unknown) {
                logger.warn('Training upload: PostProcessor falló (sesiones creadas)', { error: (postErr as Error)?.message });
            }
        }

        const actorId = req.trainingUser?.id ?? null;
        await prisma.trainingAuditLog.create({
            data: {
                id: randomUUID(),
                action: 'MANUAL_UPLOAD_USED',
                actorTrainingUserId: actorId,
                sessionId: null,
                metadata: {
                    orgId,
                    filesCount: archivosParaProcesar.length,
                    sessionsCreated: resultado.sesionesCreadas,
                } as object,
                organizationId: orgId,
            },
        });

        const vehicleResults = (resultado.sessionDetails || []).reduce(
            (acc: Record<string, { vehicleName: string; success: boolean; sessionsCreated: number; filesProcessed: number }>, d: { vehicleName?: string; success?: boolean; sessionId?: string }) => {
                const v = d.vehicleName || 'unknown';
                if (!acc[v]) acc[v] = { vehicleName: v, success: true, sessionsCreated: 0, filesProcessed: 0 };
                if (d.success === false) acc[v].success = false;
                acc[v].sessionsCreated += 1;
                acc[v].filesProcessed += 1;
                return acc;
            },
            {}
        );

        const totalAsignables = (resultado.sessionDetails || []).filter(
            (d: { sessionId?: string }) => d.sessionId && String(d.sessionId).trim() !== ''
        ).length;
        const message = totalAsignables > 0
            ? `Procesamiento completado: ${resultado.sesionesCreadas} sesiones creadas, ${totalAsignables} disponibles para asignar`
            : resultado.sesionesCreadas > 0
                ? `Procesamiento completado: ${resultado.sesionesCreadas} sesiones creadas`
                : 'Procesamiento completado';

        const sessionDetails = (resultado.sessionDetails || []).filter(
            (d: { sessionId?: string }) => d.sessionId && String(d.sessionId).trim() !== ''
        );

        return res.json({
            success: true,
            message,
            summary: {
                totalSessionsCreated: resultado.sesionesCreadas,
                totalFilesProcessed: resultado.filesProcessed,
                totalVehicles: Object.keys(vehicleResults).length,
                successfulVehicles: Object.values(vehicleResults).filter((r) => r.success).length,
            },
            results: Object.values(vehicleResults),
            sessionDetails,
        });
    } catch (err: unknown) {
        logger.error('Training admin upload error', { error: (err as Error)?.message });
        return res.status(500).json({
            success: false,
            error: (err as Error)?.message || 'Error interno',
        });
    }
}
