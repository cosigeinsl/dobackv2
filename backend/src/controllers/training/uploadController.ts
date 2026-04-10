/**
 * Training Admin Upload - Subida manual de archivos para test.
 * Usa organizationId del token Training y delega a UnifiedFileProcessorV2.
 */
import crypto from 'crypto';
import { Request, Response } from 'express';
import { prisma } from '../../lib/prisma';
import { logger } from '../../utils/logger';
import { unifiedFileProcessorV2 } from '../../services/upload/UnifiedFileProcessorV2';
import { UploadPostProcessor } from '../../services/upload/UploadPostProcessor';

function calcFileHash(buffer: Buffer): string {
    return crypto.createHash('sha256').update(buffer).digest('hex');
}

interface FileInfo {
    originalname: string;
    buffer: Buffer;
    mimetype: string;
    size: number;
}

// SECURITY: extensiones permitidas para archivos de telemetría training
const ALLOWED_EXTENSIONS = new Set(['.csv', '.txt', '.bin', '.dat', '.log', '.gz']);

// SECURITY: Magic bytes para tipos de archivo permitidos
// CSV/TEXT: puede empezar con texto, no hay magic bytes fijos
// BIN/DAT/LOG: binario genérico, sin magic bytes específicos
// GZ: 0x1f 0x8b (gzip header)
const MAGIC_BYTES: Record<string, number[][]> = {
    '.gz': [[0x1f, 0x8b]], // gzip magic bytes
};

function validateFileExtension(filename: string): boolean {
    const ext = filename.toLowerCase().lastIndexOf('.');
    if (ext === -1) return false;
    return ALLOWED_EXTENSIONS.has(filename.toLowerCase().substring(ext));
}

/**
 * SECURITY: Valida magic bytes para detectar archivos disfrazados.
 * Los archivos .gz deben tener el header gzip correcto (0x1f 0x8b).
 * Para otros tipos (csv, txt, bin, dat, log) no hay magic bytes estrictos,
 * pero verificamos que no sean ejecutables (ELF, MZ, etc).
 */
function validateMagicBytes(buffer: Buffer, filename: string): { valid: boolean; reason?: string } {
    if (buffer.length < 2) {
        return { valid: false, reason: 'Archivo vacío o muy pequeño' };
    }

    const ext = filename.toLowerCase().substring(filename.toLowerCase().lastIndexOf('.'));

    // Verificar que no sea un ejecutablo
    // ELF header: 0x7f 0x45 0x4c 0x46
    if (buffer.length >= 4 && buffer[0] === 0x7f && buffer[1] === 0x45 && buffer[2] === 0x4c && buffer[3] === 0x46) {
        return { valid: false, reason: 'Archivo ELF detectado (ejecutable)' };
    }
    // MZ header (DOS/Windows executable): 0x4d 0x5a
    if (buffer.length >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a) {
        return { valid: false, reason: 'Archivo ejecutable Windows detectado' };
    }
    // ZIP/JAR (puede contener ejecutables): 0x50 0x4b 0x03 0x04
    if (buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04) {
        return { valid: false, reason: 'Archivo ZIP/JAR detectado (puede contener ejecutables)' };
    }

    // Para archivos .gz, verificar magic bytes específicos
    if (ext === '.gz') {
        const expectedMagic = MAGIC_BYTES['.gz'];
        if (expectedMagic) {
            for (const magic of expectedMagic) {
                if (magic.every((byte, idx) => buffer[idx] === byte)) {
                    return { valid: true };
                }
            }
            return { valid: false, reason: 'Archivo .gz con header inválido' };
        }
    }

    // Para csv/txt/bin/dat/log, aceptamos cualquier contenido
    return { valid: true };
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

        // SECURITY: validar extensiones antes de procesar para evitar subida de ejecutables u otros archivos no permitidos
        const invalidFiles: string[] = [];
        const invalidMagicFiles: string[] = [];
        
        for (const fileList of Object.values(files)) {
            for (const file of fileList) {
                // Validar extensión
                if (!validateFileExtension(file.originalname)) {
                    invalidFiles.push(file.originalname);
                    continue;
                }
                
                // SECURITY: validar magic bytes para detectar archivos disfrazados
                const magicValidation = validateMagicBytes(file.buffer, file.originalname);
                if (!magicValidation.valid) {
                    invalidMagicFiles.push(`${file.originalname} (${magicValidation.reason})`);
                }
            }
        }
        
        if (invalidFiles.length > 0) {
            logger.warn('Training upload: archivos con extensión no permitida rechazados', { orgId, invalidFiles });
            return res.status(400).json({
                success: false,
                error: `Extensión de archivo no permitida: ${invalidFiles.join(', ')}. Se aceptan: ${[...ALLOWED_EXTENSIONS].join(', ')}`,
            });
        }
        
        if (invalidMagicFiles.length > 0) {
            logger.warn('Training upload: archivos con magic bytes inválidos rechazados', { orgId, invalidMagicFiles });
            return res.status(400).json({
                success: false,
                error: `Archivos rechazados por contenido sospechoso: ${invalidMagicFiles.join(', ')}`,
            });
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

        // Calcular hashes de todos los archivos y verificar duplicados antes de procesar
        interface FileBatchItem {
            nombre: string;
            buffer: Buffer;
            fileType: string;
            originalname: string;
            hash: string;
        }
        const archivosConHash: FileBatchItem[] = [];
        for (const [fieldName, fileList] of Object.entries(files)) {
            for (const file of fileList) {
                archivosConHash.push({
                    nombre: file.originalname,
                    buffer: file.buffer,
                    fileType: fieldName, // 'GPS' | 'ESTABILIDAD' | 'ROTATIVO'
                    originalname: file.originalname,
                    hash: calcFileHash(file.buffer),
                });
            }
        }

        const hashes = archivosConHash.map((f) => f.hash);

        // Verificar duplicados: mismo hash ya procesado para esta organización
        const existingLogs = await prisma.trainingUploadLog.findMany({
            where: {
                organizationId: orgId,
                fileHash: { in: hashes },
            },
            select: { fileHash: true, fileName: true, createdAt: true, sessionId: true },
        });

        if (existingLogs.length > 0) {
            const actorId = req.trainingUser?.id ?? null;
            await prisma.trainingAuditLog.create({
                data: {
                    action: 'UPLOAD_DUPLICATE',
                    actorTrainingUserId: actorId,
                    sessionId: existingLogs[0].sessionId ?? null,
                    metadata: {
                        orgId,
                        duplicateFiles: existingLogs.map((l) => ({
                            fileName: l.fileName,
                            createdAt: l.createdAt,
                        })),
                    } as object,
                    organizationId: orgId,
                },
            });

            const duplicateDetails = existingLogs.map((l) => ({
                fileName: l.fileName,
                createdAt: l.createdAt,
            }));
            return res.status(409).json({
                success: false,
                error: `Archivos duplicados: ${existingLogs.map((l) => l.fileName).join(', ')} ya fueron procesados para esta organización`,
                duplicates: duplicateDetails,
            });
        }

        const archivosParaProcesar = archivosConHash.map((f) => ({ nombre: f.nombre, buffer: f.buffer }));

        logger.info('Training admin upload', { orgId, files: archivosParaProcesar.length });

        const { UPLOAD_CONFIG } = await import('../../services/upload/UploadConfig');
        const resultado = await unifiedFileProcessorV2.procesarArchivos(
            archivosParaProcesar,
            orgId,
            adminUser.id,
            { ...UPLOAD_CONFIG, trainingMode: true }
        );

        // Registrar archivos procesados en el log para evitar duplicados futuros
        const actorId = req.trainingUser?.id ?? null;
        if (actorId && resultado.sessionIds && resultado.sessionIds.length > 0) {
            const primarySessionId = resultado.sessionIds[0];
            const uploadLogEntries = archivosConHash.map((f) => ({
                sessionId: primarySessionId,
                organizationId: orgId,
                fileHash: f.hash,
                fileName: f.originalname,
                fileType: f.fileType,
                uploadedBy: actorId,
            }));
            try {
                await prisma.trainingUploadLog.createMany({
                    data: uploadLogEntries,
                    skipDuplicates: true,
                });
            } catch (logErr: unknown) {
                logger.warn('Training upload: no se pudo registrar upload log (no crítico)', {
                    error: (logErr as Error)?.message,
                });
            }
        }

        let speedViolationWarning: string | undefined;
        if (resultado.sessionIds && resultado.sessionIds.length > 0) {
            try {
                await UploadPostProcessor.process(resultado.sessionIds);
                try {
                    const { processSessionsWithAdvancedViolations } = await import('../../services/SpeedViolationPostProcessor');
                    await processSessionsWithAdvancedViolations(resultado.sessionIds);
                } catch (postErr2: unknown) {
                    logger.warn('Training upload: SpeedViolationPostProcessor falló', { error: (postErr2 as Error)?.message });
                    speedViolationWarning = 'Las métricas de velocidad no pudieron calcularse. Usa "Reprocesar" en la sesión para reintentarlo.';
                }
            } catch (postErr: unknown) {
                logger.warn('Training upload: PostProcessor falló (sesiones creadas)', { error: (postErr as Error)?.message });
            }
        }

        await prisma.trainingAuditLog.create({
            data: {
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
            ...(speedViolationWarning ? { speedViolationWarning } : {}),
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
