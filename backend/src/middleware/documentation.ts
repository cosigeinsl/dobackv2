import { EventSeverity, EventStatus, EventType } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import fs from 'fs/promises';
import path from 'path';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { AppError } from './error';

interface DocumentConfig {
    type: 'manual' | 'report' | 'maintenance';
    format: 'pdf' | 'json' | 'html';
    vehicleId?: string;
    organizationId?: string;
}

interface DocumentMetadata {
    documentType: string;
    format: string;
    path: string;
    vehicleId?: string;
    organizationId?: string;
}

interface DocumentEvent {
    id: string;
    type: EventType;
    severity?: EventSeverity;
    description?: string;
    metadata: DocumentMetadata;
    vehicleId?: string;
    organizationId?: string;
}

// Generar nombre de archivo
const generateFileName = (config: DocumentConfig, data: Record<string, unknown>): string => {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const prefix = config.type === 'manual' ? 'MAN' : config.type === 'report' ? 'REP' : 'MNT';
    const identifier = data.id || data.vehicleId || data.organizationId || 'GEN';
    return `${prefix}_${identifier}_${timestamp}.${config.format}`;
};

// Generar documento HTML
const generateHtmlDocument = (data: Record<string, unknown>, template: string): string => {
    // Aquí iría la lógica para generar HTML usando un motor de plantillas
    return template.replace(/\{\{(\w+)\}\}/g, (match, key) => (data[key] as string | undefined) || '');
};

// Generar documento JSON
const generateJsonDocument = (data: unknown): string => {
    return JSON.stringify(data, null, 2);
};

// Middleware para generar documentación
export const documentGeneratorMiddleware = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const config: DocumentConfig = req.body;
        const data = req.body.data;
        const organizationId = req.orgId ?? '';

        // Validar configuración
        if (!config.type || !config.format) {
            throw new AppError('Configuración de documento inválida', 400);
        }

        // Generar nombre de archivo
        const fileName = generateFileName(config, data);
        const filePath = path.join('uploads', 'documents', fileName);

        // Generar contenido según formato
        let content: string;
        switch (config.format) {
            case 'html':
                const template = await fs.readFile(
                    path.join('templates', `${config.type}.html`),
                    'utf-8'
                );
                content = generateHtmlDocument(data, template);
                break;
            case 'json':
                content = generateJsonDocument(data);
                break;
            default:
                throw new AppError('Formato no soportado', 400);
        }

        // Guardar documento
        await fs.mkdir(path.dirname(filePath), { recursive: true });
        await fs.writeFile(filePath, content);

        const payload = {
            documentType: config.type.toUpperCase(),
            format: config.format.toUpperCase(),
            path: filePath,
            ...(config.vehicleId && { vehicleId: config.vehicleId }),
            ...(organizationId && { organizationId })
        };
        const documentEvent = await prisma.event.create({
            data: {
                type: EventType.CUSTOM,
                status: EventStatus.ACTIVE,
                organizationId,
                timestamp: new Date(),
                updatedAt: new Date(),
                data: payload,
                displayData: payload
            }
        });

        (req as Request & { document?: unknown }).document = {
            id: documentEvent.id,
            path: filePath,
            type: config.type,
            format: config.format,
            metadata: payload
        };

        next();
    } catch (error) {
        next(error);
    }
};

// Middleware para listar documentos
export const documentListMiddleware = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const vehicleId = req.query.vehicleId != null ? String(req.query.vehicleId) : undefined;
        const organizationId = req.orgId ?? req.user?.organizationId ?? undefined;
        const type = req.query.type as string;

        // Buscar documentos (Event: CUSTOM; documentType en data/displayData)
        const documentEvents = await prisma.event.findMany({
            where: {
                type: EventType.CUSTOM,
                ...(vehicleId && { EventVehicle: { some: { vehicleId } } }),
                ...(organizationId && { organizationId })
            },
            orderBy: {
                createdAt: 'desc'
            }
        });

        const validDocuments = await Promise.all(
            documentEvents.map(async (doc) => {
                try {
                    const raw = (doc.data as Record<string, unknown>) ?? (doc.displayData as Record<string, unknown>);
                    const metadata = raw && typeof raw.documentType === 'string' ? (raw as unknown as DocumentMetadata) : null;
                    if (!metadata?.path) return null;
                    await fs.access(metadata.path);
                    const display = doc.displayData as Record<string, unknown> | null;
                    return {
                        ...doc,
                        description: display?.description as string | undefined,
                        metadata
                    };
                } catch {
                    return null;
                }
            })
        ).then((docs) => docs.filter((doc): doc is NonNullable<typeof doc> => doc !== null));

        // Almacenar documentos en la respuesta
        (req as Request & { documents?: unknown[] }).documents = validDocuments;
        next();
    } catch (error) {
        next(error);
    }
};

// Middleware para eliminar documentos
export const documentDeleteMiddleware = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const documentId = req.params.documentId as string;
        if (!documentId) {
            throw new AppError('ID de documento inválido', 400);
        }

        const documentEvent = await prisma.event.findFirst({
            where: {
                id: documentId,
                type: EventType.CUSTOM
            }
        });

        if (!documentEvent) {
            throw new AppError('Documento no encontrado', 404);
        }

        const metadata = (documentEvent.data as Record<string, unknown>) || {};
        const pathVal = metadata.path as string | undefined;
        if (!pathVal) {
            throw new AppError('Ruta del documento no encontrada', 404);
        }

        try {
            await fs.unlink(pathVal);
        } catch (error) {
            logger.warn('Error eliminando archivo', { error, path: pathVal });
        }

        await prisma.event.delete({
            where: { id: documentId }
        });

        next();
    } catch (error) {
        next(error);
    }
};
