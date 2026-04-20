/**
 * Forensic Session Validator — endpoints read-only.
 *
 * Da acceso controlado a los archivos raw originales en disco
 * (GPS / ESTABILIDAD / ROTATIVO / CAN) para cruzarlos con lo que
 * la app muestra. Solo lectura. ADMIN-only. Org-scoped.
 */

import { Router } from 'express';
import { promises as fs } from 'fs';
import path from 'path';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { getDatosDobackPath } from '../config/paths';
import { getFolderNameForOrganization } from '../services/IngestionFileUtils';
import { logger } from '../utils/logger';

const router: Router = Router();

type RawFileType = 'GPS' | 'ESTABILIDAD' | 'ROTATIVO' | 'CAN';

const FILE_TYPES: RawFileType[] = ['GPS', 'ESTABILIDAD', 'ROTATIVO', 'CAN'];

// Los folders en disco no son siempre mayúsculas: `estabilidad` va en minúsculas.
const FOLDER_NAME: Record<RawFileType, string> = {
    GPS: 'GPS',
    ESTABILIDAD: 'estabilidad',
    ROTATIVO: 'ROTATIVO',
    CAN: 'CAN',
};

const MAX_LINES_PER_REQUEST = 2000;
const DEFAULT_LINES_PER_REQUEST = 500;

const listQuerySchema = z.object({
    vehicleId: z.string().uuid('vehicleId debe ser UUID'),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date debe ser YYYY-MM-DD'),
});

const readQuerySchema = listQuerySchema.extend({
    type: z.enum(['GPS', 'ESTABILIDAD', 'ROTATIVO', 'CAN']),
    offset: z.coerce.number().int().min(0).default(0),
    limit: z.coerce.number().int().min(1).max(MAX_LINES_PER_REQUEST).default(DEFAULT_LINES_PER_REQUEST),
});

/**
 * Solo ADMIN o GLOBAL_ADMIN pueden acceder.
 * MANAGER ve su org pero nunca los archivos raw — esto es herramienta de diagnóstico.
 */
router.use((req, res, next) => {
    const role = req.user?.role;
    if (role !== 'ADMIN' && role !== 'GLOBAL_ADMIN') {
        return res.status(403).json({ success: false, error: 'ADMIN only' });
    }
    next();
});

/**
 * Resuelve (vehicleId, orgId, date) → array de paths de archivos raw existentes.
 * GLOBAL_ADMIN puede inspeccionar cualquier org; ADMIN solo la suya.
 * Retorna null si el vehículo no existe o no pertenece a la org.
 */
async function resolveVehicleRawContext(
    vehicleId: string,
    reqOrgId: string,
    role: string
): Promise<{ vehicle: { identifier: string; name: string; id: string }; orgFolder: string; baseDir: string } | null> {
    const whereOrg = role === 'GLOBAL_ADMIN' ? {} : { organizationId: reqOrgId };
    const vehicle = await prisma.vehicle.findFirst({
        where: { id: vehicleId, ...whereOrg },
        select: { id: true, identifier: true, name: true, organizationId: true },
    });
    if (!vehicle) return null;

    const org = await prisma.organization.findUnique({
        where: { id: vehicle.organizationId },
        select: { name: true },
    });
    if (!org) return null;

    const orgFolder = getFolderNameForOrganization(org.name);
    const baseDir = getDatosDobackPath();
    return { vehicle, orgFolder, baseDir };
}

/**
 * Construye el path del directorio `{base}/{orgFolder}/{vehicleIdentifier}/{folderForType}`.
 * Valida que el resultado canónico sea descendiente del base (anti path-traversal).
 */
function resolveTypeDir(baseDir: string, orgFolder: string, vehicleIdentifier: string, type: RawFileType): string | null {
    const candidate = path.resolve(path.join(baseDir, orgFolder, vehicleIdentifier.toLowerCase(), FOLDER_NAME[type]));
    const canonicalBase = path.resolve(baseDir);
    if (!candidate.startsWith(canonicalBase + path.sep) && candidate !== canonicalBase) {
        return null;
    }
    return candidate;
}

/**
 * Busca archivos del día para un tipo dado.
 * Acepta el patrón `{TYPE}_DOBACK{NNN}_{YYYYMMDD}*.txt` (incluye sufijos `_0`, `_AUTO`, `_realTime`).
 */
async function findFilesForDay(typeDir: string, type: RawFileType, vehicleIdentifier: string, date: string): Promise<string[]> {
    let entries: string[];
    try {
        entries = await fs.readdir(typeDir);
    } catch {
        return [];
    }
    const dateCompact = date.replace(/-/g, '');
    const idUpper = vehicleIdentifier.toUpperCase();
    const prefix = `${type}_${idUpper}_${dateCompact}`;
    return entries
        .filter(name => name.startsWith(prefix) && name.toLowerCase().endsWith('.txt'))
        .sort()
        .map(name => path.join(typeDir, name));
}

/**
 * GET /api/admin/forensics/files/list?vehicleId=UUID&date=YYYY-MM-DD
 *
 * Lista archivos raw disponibles en disco para (vehículo, día), con metadata:
 * bytes, líneas, paths. El frontend usa esto para el árbol inicial.
 */
router.get('/files/list', async (req, res) => {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.errors[0]?.message ?? 'Parámetros inválidos' });
    }
    const { vehicleId, date } = parsed.data;

    try {
        const ctx = await resolveVehicleRawContext(vehicleId, req.orgId!, req.user!.role);
        if (!ctx) return res.status(404).json({ success: false, error: 'Vehículo no encontrado en la organización' });

        const perType: Record<RawFileType, unknown> = {} as Record<RawFileType, unknown>;
        for (const type of FILE_TYPES) {
            const dir = resolveTypeDir(ctx.baseDir, ctx.orgFolder, ctx.vehicle.identifier, type);
            if (!dir) {
                perType[type] = { exists: false, files: [], totalBytes: 0, totalLines: 0 };
                continue;
            }
            const files = await findFilesForDay(dir, type, ctx.vehicle.identifier, date);
            const filesMeta = await Promise.all(files.map(async (filePath) => {
                const stat = await fs.stat(filePath).catch(() => null);
                if (!stat) return null;
                const lineCount = await countLines(filePath);
                return {
                    name: path.basename(filePath),
                    path: filePath,
                    bytes: stat.size,
                    lines: lineCount,
                    mtime: stat.mtime.toISOString(),
                };
            }));
            const clean = filesMeta.filter((x): x is NonNullable<typeof x> => x !== null);
            perType[type] = {
                exists: clean.length > 0,
                files: clean,
                totalBytes: clean.reduce((a, f) => a + f.bytes, 0),
                totalLines: clean.reduce((a, f) => a + f.lines, 0),
            };
        }

        return res.json({
            success: true,
            vehicle: { id: ctx.vehicle.id, identifier: ctx.vehicle.identifier, name: ctx.vehicle.name },
            orgFolder: ctx.orgFolder,
            date,
            files: perType,
        });
    } catch (error) {
        logger.error('[adminForensics] list error', error);
        return res.status(500).json({ success: false, error: 'Error interno leyendo archivos raw' });
    }
});

/**
 * GET /api/admin/forensics/files/read?vehicleId=UUID&date=YYYY-MM-DD&type=ESTABILIDAD&offset=0&limit=500
 *
 * Devuelve un slice paginado del (o los) archivo raw. Concatena todos los archivos
 * del día para el tipo pedido, preservando orden lexicográfico del filename.
 */
router.get('/files/read', async (req, res) => {
    const parsed = readQuerySchema.safeParse(req.query);
    if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.errors[0]?.message ?? 'Parámetros inválidos' });
    }
    const { vehicleId, date, type, offset, limit } = parsed.data;

    try {
        const ctx = await resolveVehicleRawContext(vehicleId, req.orgId!, req.user!.role);
        if (!ctx) return res.status(404).json({ success: false, error: 'Vehículo no encontrado en la organización' });

        const dir = resolveTypeDir(ctx.baseDir, ctx.orgFolder, ctx.vehicle.identifier, type);
        if (!dir) return res.status(400).json({ success: false, error: 'Path inválido' });

        const files = await findFilesForDay(dir, type, ctx.vehicle.identifier, date);
        if (files.length === 0) {
            return res.json({ success: true, type, date, offset, limit, totalLines: 0, lines: [], sources: [] });
        }

        const { lines, totalLines, sources } = await readSliceFromFiles(files, offset, limit);
        return res.json({
            success: true,
            type,
            date,
            offset,
            limit,
            totalLines,
            returnedLines: lines.length,
            lines,
            sources,
        });
    } catch (error) {
        logger.error('[adminForensics] read error', error);
        return res.status(500).json({ success: false, error: 'Error interno leyendo archivo raw' });
    }
});

/**
 * Cuenta líneas de un archivo en streaming para no cargar 300k líneas en memoria.
 */
async function countLines(filePath: string): Promise<number> {
    const { createReadStream } = await import('fs');
    const readline = await import('readline');
    return new Promise((resolve, reject) => {
        let count = 0;
        const rl = readline.createInterface({ input: createReadStream(filePath), crlfDelay: Infinity });
        rl.on('line', () => { count++; });
        rl.on('close', () => resolve(count));
        rl.on('error', reject);
    });
}

/**
 * Lee un slice [offset, offset+limit) atravesando N archivos concatenados lógicamente.
 * Usa streaming para no cargar archivos enteros en memoria.
 */
async function readSliceFromFiles(
    files: string[],
    offset: number,
    limit: number
): Promise<{ lines: Array<{ absoluteIndex: number; source: string; text: string }>; totalLines: number; sources: string[] }> {
    const { createReadStream } = await import('fs');
    const readline = await import('readline');
    const sources = files.map(f => path.basename(f));
    const lines: Array<{ absoluteIndex: number; source: string; text: string }> = [];
    const target = offset + limit;
    let absoluteIndex = 0;

    for (const file of files) {
        if (lines.length >= limit) {
            // Seguimos contando totales pero sin push.
            const remaining = await countLines(file);
            absoluteIndex += remaining;
            continue;
        }
        const sourceName = path.basename(file);
        await new Promise<void>((resolve, reject) => {
            const rl = readline.createInterface({ input: createReadStream(file), crlfDelay: Infinity });
            rl.on('line', (text) => {
                if (absoluteIndex >= offset && absoluteIndex < target) {
                    lines.push({ absoluteIndex, source: sourceName, text });
                }
                absoluteIndex++;
            });
            rl.on('close', resolve);
            rl.on('error', reject);
        });
    }

    return { lines, totalLines: absoluteIndex, sources };
}

export default router;
