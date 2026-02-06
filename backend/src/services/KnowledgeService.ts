/**
 * Servicio de Base de Conocimiento: documentos por organización.
 * Almacena metadatos en BD y archivos PDF en disco (uploads/knowledge).
 */

import fs from 'fs';
import path from 'path';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

const UPLOAD_DIR = path.join(__dirname, '../../uploads/knowledge');

function ensureUploadDir(): void {
    if (!fs.existsSync(UPLOAD_DIR)) {
        fs.mkdirSync(UPLOAD_DIR, { recursive: true });
        logger.info('[KnowledgeService] Directorio de subida creado', { dir: UPLOAD_DIR });
    }
}

export interface KnowledgeDocumentRow {
    id: string;
    name: string;
    type: string;
    organizationId: string;
    filePath: string;
    mimeType: string | null;
    createdAt: Date;
    updatedAt: Date;
}

export interface KnowledgeDocumentPublic {
    id: string;
    name: string;
    type: string;
    createdAt: string;
    url: string;
}

export const knowledgeService = {
    async listDocuments(organizationId: string): Promise<KnowledgeDocumentPublic[]> {
        const docs = await prisma.knowledgeDocument.findMany({
            where: { organizationId },
            orderBy: { createdAt: 'desc' },
        });
        return docs.map((d) => ({
            id: d.id,
            name: d.name,
            type: d.type,
            createdAt: d.createdAt.toISOString(),
            url: `/api/knowledge/documents/${d.id}/download`,
        }));
    },

    async createDocument(
        organizationId: string,
        name: string,
        type: string,
        file: { originalname: string; path: string; mimetype?: string }
    ): Promise<KnowledgeDocumentPublic> {
        ensureUploadDir();
        const filename = path.basename(file.path);
        const destDir = path.join(UPLOAD_DIR, organizationId);
        if (!fs.existsSync(destDir)) {
            fs.mkdirSync(destDir, { recursive: true });
        }
        const destPath = path.join(destDir, filename);
        fs.renameSync(file.path, destPath);
        const filePath = path.join('knowledge', organizationId, filename).replace(/\\/g, '/');

        const doc = await prisma.knowledgeDocument.create({
            data: {
                name: name || file.originalname,
                type: type || 'Todos',
                organizationId,
                filePath,
                mimeType: file.mimetype || 'application/pdf',
                updatedAt: new Date(),
            },
        });
        logger.info('[KnowledgeService] Documento creado', { id: doc.id, name: doc.name, organizationId });
        return {
            id: doc.id,
            name: doc.name,
            type: doc.type,
            createdAt: doc.createdAt.toISOString(),
            url: `/api/knowledge/documents/${doc.id}/download`,
        };
    },

    async getDocumentById(id: string, organizationId: string): Promise<{ filePath: string; name: string; mimeType: string | null } | null> {
        const doc = await prisma.knowledgeDocument.findFirst({
            where: { id, organizationId },
        });
        if (!doc) return null;
        const absolutePath = path.join(UPLOAD_DIR, '..', doc.filePath);
        if (!fs.existsSync(absolutePath)) {
            logger.warn('[KnowledgeService] Archivo no encontrado en disco', { id, filePath: doc.filePath });
            return null;
        }
        return {
            filePath: absolutePath,
            name: doc.name,
            mimeType: doc.mimeType,
        };
    },

    async deleteDocument(id: string, organizationId: string): Promise<boolean> {
        const doc = await prisma.knowledgeDocument.findFirst({
            where: { id, organizationId },
        });
        if (!doc) return false;
        const absolutePath = path.join(UPLOAD_DIR, '..', doc.filePath);
        if (fs.existsSync(absolutePath)) {
            fs.unlinkSync(absolutePath);
        }
        await prisma.knowledgeDocument.delete({ where: { id } });
        logger.info('[KnowledgeService] Documento eliminado', { id, organizationId });
        return true;
    },
};
