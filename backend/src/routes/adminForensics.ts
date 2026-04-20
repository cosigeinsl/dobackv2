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
import { parseEstabilidadRobust } from '../services/parsers/RobustStabilityParser';
import { parseGPSRobust } from '../services/parsers/RobustGPSParser';
import { parseRotativoRobust } from '../services/parsers/RobustRotativoParser';
import { SEVERITY_THRESHOLDS, SIF_THRESHOLDS, getSeverity } from '../config/thresholds';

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

const analyzeQuerySchema = listQuerySchema.extend({
    topSuspects: z.coerce.number().int().min(0).max(500).default(50),
    diffWindowSec: z.coerce.number().int().min(1).max(60).default(10),
});

/**
 * Inconsistencias lógicas detectadas en la taxonomía del detector de eventos.
 * Listado estático — cada entrada describe una combinación de tipos de evento
 * que es físicamente imposible en un camión de bomberos.
 */
const LOGICAL_INCONSISTENCIES: Array<{
    id: string;
    title: string;
    explanation: string;
    triggeringTypes: string[][];
    reference: string;
}> = [
    {
        id: 'INCONS-01',
        title: 'CURVA_RAPIDA + VUELCO_FRONTAL pueden coexistir',
        explanation: 'Una curva produce aceleración lateral → riesgo de vuelco LATERAL (roll). Vuelco frontal implica pitch por frenada/aceleración longitudinal, no curva. La combinación es físicamente imposible.',
        triggeringTypes: [
            ['CURVA_RAPIDA_DERECHA', 'VUELCO_FRONTAL'],
            ['CURVA_RAPIDA_DERECHA', 'VUELCO_FRONTAL_CRITICO'],
            ['CURVA_RAPIDA_IZQUIERDA', 'VUELCO_FRONTAL'],
            ['CURVA_RAPIDA_IZQUIERDA', 'VUELCO_FRONTAL_CRITICO'],
        ],
        reference: 'backend/src/utils/eventTypeCanonicalizer.ts:114-126 — falta en CONTRADICTION_GROUPS',
    },
    {
        id: 'INCONS-02',
        title: 'FRENADA_SEVERA + VUELCO_LATERAL pueden coexistir',
        explanation: 'Frenada fuerte produce pitch (cabeceo hacia adelante) → riesgo FRONTAL, no lateral. El vuelco lateral requiere roll por curva, no frenada.',
        triggeringTypes: [
            ['FRENADA_SEVERA', 'VUELCO_LATERAL_DERECHA'],
            ['FRENADA_SEVERA', 'VUELCO_LATERAL_IZQUIERDA'],
            ['FRENADA_BRUSCA', 'VUELCO_LATERAL_DERECHA'],
            ['FRENADA_BRUSCA', 'VUELCO_LATERAL_IZQUIERDA'],
        ],
        reference: 'backend/src/utils/eventTypeCanonicalizer.ts:41-59',
    },
    {
        id: 'INCONS-03',
        title: 'MANIOBRA_BRUSCA sin eje definido',
        explanation: 'Es un fallback sin especificar si la maniobra es longitudinal o lateral. Ambiguo para diagnóstico forense.',
        triggeringTypes: [['MANIOBRA_BRUSCA']],
        reference: 'backend/src/services/EventDetectorWithGPS.ts:485-488',
    },
    {
        id: 'INCONS-04',
        title: 'Umbral SIF=0.17 diseñado para turismos, no camiones de bomberos',
        explanation: 'El umbral crítico SIF=0.17 fue calibrado para vehículos livianos. Un camión de bomberos nunca alcanza valores tan bajos en operación normal, lo que hace que el umbral sea inútil o falso positivo.',
        triggeringTypes: [],
        reference: 'backend/src/config/thresholds.ts:13-14',
    },
    {
        id: 'INCONS-05',
        title: 'Etiqueta VUELCO_FRONTAL en camión de bomberos',
        explanation: 'Un camión de bomberos no vuelca frontalmente (físicamente improbable dada su geometría). La métrica SIF detecta PITCH crítico por frenada, no riesgo de vuelco frontal real. La etiqueta induce a error al operario.',
        triggeringTypes: [['VUELCO_FRONTAL'], ['VUELCO_FRONTAL_CRITICO']],
        reference: 'backend/src/services/EventDetectorWithGPS.ts:1260-1272, sifCalculator.ts:17,89',
    },
];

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

/**
 * Lee el archivo raw completo del día para un tipo dado (concatenado).
 * Usa readFile directo porque los parsers esperan un Buffer en memoria.
 */
async function readFullDayBuffer(
    baseDir: string, orgFolder: string, vehicleIdentifier: string, date: string, type: RawFileType
): Promise<{ buffer: Buffer; sources: string[] } | null> {
    const dir = resolveTypeDir(baseDir, orgFolder, vehicleIdentifier, type);
    if (!dir) return null;
    const files = await findFilesForDay(dir, type, vehicleIdentifier, date);
    if (files.length === 0) return null;
    const parts: Buffer[] = [];
    for (const file of files) {
        parts.push(await fs.readFile(file));
        // Asegurar newline entre archivos concatenados.
        if (parts[parts.length - 1]!.length > 0 && parts[parts.length - 1]![parts[parts.length - 1]!.length - 1] !== 0x0a) {
            parts.push(Buffer.from('\n'));
        }
    }
    return { buffer: Buffer.concat(parts), sources: files.map(f => path.basename(f)) };
}

/**
 * GET /api/admin/forensics/analyze?vehicleId=UUID&date=YYYY-MM-DD[&topSuspects=50][&diffWindowSec=10]
 *
 * Corre los parsers robustos sobre los archivos raw del día, calcula resumen,
 * cruza con eventos/sesiones de BD y devuelve el informe forense.
 */
router.get('/analyze', async (req, res) => {
    const parsed = analyzeQuerySchema.safeParse(req.query);
    if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.errors[0]?.message ?? 'Parámetros inválidos' });
    }
    const { vehicleId, date, topSuspects, diffWindowSec } = parsed.data;

    try {
        const ctx = await resolveVehicleRawContext(vehicleId, req.orgId!, req.user!.role);
        if (!ctx) return res.status(404).json({ success: false, error: 'Vehículo no encontrado en la organización' });

        const baseDate = new Date(`${date}T00:00:00.000Z`);

        // --- Parse raw ---
        const [stabRead, gpsRead, rotRead] = await Promise.all([
            readFullDayBuffer(ctx.baseDir, ctx.orgFolder, ctx.vehicle.identifier, date, 'ESTABILIDAD'),
            readFullDayBuffer(ctx.baseDir, ctx.orgFolder, ctx.vehicle.identifier, date, 'GPS'),
            readFullDayBuffer(ctx.baseDir, ctx.orgFolder, ctx.vehicle.identifier, date, 'ROTATIVO'),
        ]);

        const stabResult = stabRead ? parseEstabilidadRobust(stabRead.buffer, baseDate) : null;
        const gpsResult = gpsRead ? parseGPSRobust(gpsRead.buffer, baseDate) : null;
        const rotResult = rotRead ? parseRotativoRobust(rotRead.buffer, baseDate) : null;

        // --- Resumen raw ESTABILIDAD ---
        let stabSummary: Record<string, unknown> = { exists: false };
        let suspectPoints: Array<Record<string, unknown>> = [];
        if (stabResult) {
            const meds = stabResult.mediciones;
            const sis = meds.map(m => m.si).filter(v => Number.isFinite(v));
            const sifs = meds.map(m => m.sif).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
            stabSummary = {
                exists: true,
                sources: stabRead!.sources,
                totalSamples: stabResult.estadisticas.total,
                validSamples: stabResult.estadisticas.validas,
                timeRange: meds.length > 0 ? { start: meds[0]!.timestamp.toISOString(), end: meds[meds.length - 1]!.timestamp.toISOString() } : null,
                si: statsOf(sis),
                sif: statsOf(sifs),
                problemas: stabResult.problemas.slice(0, 20),
                problemasTotal: stabResult.problemas.length,
                countsBySeverity: {
                    GRAVE: meds.filter(m => m.si < SEVERITY_THRESHOLDS.GRAVE.max).length,
                    MODERADA: meds.filter(m => m.si >= SEVERITY_THRESHOLDS.GRAVE.max && m.si < SEVERITY_THRESHOLDS.MODERADA.max).length,
                    LEVE: meds.filter(m => m.si >= SEVERITY_THRESHOLDS.MODERADA.max && m.si < SEVERITY_THRESHOLDS.LEVE.max).length,
                    sifCritical: meds.filter(m => typeof m.sif === 'number' && m.sif < SIF_THRESHOLDS.CRITICAL).length,
                },
            };
            // Top-N suspects: menores SI (más graves).
            suspectPoints = [...meds]
                .filter(m => m.si < SEVERITY_THRESHOLDS.LEVE.max)
                .sort((a, b) => a.si - b.si)
                .slice(0, topSuspects)
                .map(m => ({
                    timestamp: m.timestamp.toISOString(),
                    si: round(m.si, 4),
                    sif: typeof m.sif === 'number' ? round(m.sif, 4) : null,
                    severity: getSeverity(m.si),
                    ax: round(m.ax, 2), ay: round(m.ay, 2), az: round(m.az, 2),
                    gx: round(m.gx, 2), gy: round(m.gy, 2), gz: round(m.gz, 2),
                    roll: round(m.roll, 2), pitch: round(m.pitch, 2),
                }));
        }

        // --- Resumen raw GPS ---
        let gpsSummary: Record<string, unknown> = { exists: false };
        if (gpsResult) {
            const pts = gpsResult.puntos;
            const speeds = pts.map(p => p.speed).filter(v => Number.isFinite(v) && v > 0);
            gpsSummary = {
                exists: true,
                sources: gpsRead!.sources,
                totalPoints: gpsResult.estadisticas.total,
                validPoints: gpsResult.estadisticas.validas,
                coveragePct: gpsResult.estadisticas.porcentajeValido,
                timeRange: pts.length > 0 ? { start: pts[0]!.timestamp.toISOString(), end: pts[pts.length - 1]!.timestamp.toISOString() } : null,
                speed: statsOf(speeds),
                problemas: gpsResult.problemas.slice(0, 20),
                problemasTotal: gpsResult.problemas.length,
            };
        }

        // --- Resumen raw ROTATIVO ---
        let rotSummary: Record<string, unknown> = { exists: false };
        if (rotResult) {
            const meds = rotResult.mediciones;
            const activations = meds.filter(m => m.state === '1').length;
            rotSummary = {
                exists: true,
                sources: rotRead!.sources,
                totalSamples: rotResult.estadisticas.total,
                validSamples: rotResult.estadisticas.validas,
                activations,
                problemasTotal: rotResult.problemas.length,
            };
        }

        // --- BD: sesiones + eventos del día ---
        const dayStart = new Date(`${date}T00:00:00.000Z`);
        const dayEnd = new Date(`${date}T23:59:59.999Z`);

        const sessions = await prisma.session.findMany({
            where: {
                vehicleId: ctx.vehicle.id,
                ...(req.user!.role !== 'GLOBAL_ADMIN' ? { organizationId: req.orgId } : {}),
                startTime: { gte: dayStart, lte: dayEnd },
            },
            select: { id: true, startTime: true, endTime: true },
            orderBy: { startTime: 'asc' },
        });

        const sessionIds = sessions.map(s => s.id);
        const rawEvents = sessionIds.length === 0
            ? []
            : await prisma.stability_events.findMany({
                where: { session_id: { in: sessionIds }, timestamp: { gte: dayStart, lte: dayEnd } },
                select: {
                    id: true, timestamp: true, type: true, severity: true,
                    lat: true, lon: true, speed: true, session_id: true, details: true,
                },
                orderBy: { timestamp: 'asc' },
                take: 5000,
            });

        const events = rawEvents.map(e => {
            const details = (e.details ?? {}) as Record<string, unknown>;
            const si = typeof details.si === 'number' ? details.si : (typeof details.stabilityIndex === 'number' ? details.stabilityIndex : null);
            const sif = typeof details.sif === 'number' ? details.sif : null;
            return {
                id: e.id,
                timestamp: e.timestamp,
                eventType: String(e.type ?? ''),
                severity: e.severity ?? null,
                stabilityIndex: si,
                sif,
                latitude: e.lat,
                longitude: e.lon,
                speed: e.speed,
                sessionId: e.session_id,
            };
        });

        // --- Inconsistencias lógicas detectadas en los eventos BD ---
        const inconsistenciesDetected = LOGICAL_INCONSISTENCIES.map(inc => {
            const affectedEventIds: string[] = [];
            for (const ev of events) {
                const types = String(ev.eventType).split(/[,;|]\s*/).map(s => s.trim()).filter(Boolean);
                for (const combo of inc.triggeringTypes) {
                    if (combo.every(t => types.includes(t))) {
                        affectedEventIds.push(ev.id);
                        break;
                    }
                }
            }
            return { ...inc, affectedCount: affectedEventIds.length, affectedSample: affectedEventIds.slice(0, 10) };
        });

        // --- Diff raw vs BD ---
        const windowMs = diffWindowSec * 1000;
        let orphans = 0;
        const orphanSample: Array<Record<string, unknown>> = [];
        if (stabResult) {
            for (const sp of suspectPoints) {
                const ts = new Date(sp.timestamp as string).getTime();
                const hit = events.some(ev => Math.abs(ev.timestamp.getTime() - ts) <= windowMs);
                if (!hit) {
                    orphans++;
                    if (orphanSample.length < 20) orphanSample.push(sp);
                }
            }
        }

        let floating = 0;
        const floatingSample: Array<Record<string, unknown>> = [];
        if (stabResult) {
            const meds = stabResult.mediciones;
            const firstTs = meds[0]?.timestamp.getTime();
            const lastTs = meds[meds.length - 1]?.timestamp.getTime();
            for (const ev of events) {
                const ts = ev.timestamp.getTime();
                const outOfRange = firstTs === undefined || lastTs === undefined || ts < firstTs - windowMs || ts > lastTs + windowMs;
                if (outOfRange) {
                    floating++;
                    if (floatingSample.length < 20) {
                        floatingSample.push({
                            eventId: ev.id, timestamp: ev.timestamp.toISOString(),
                            type: ev.eventType, severity: ev.severity, si: ev.stabilityIndex,
                        });
                    }
                }
            }
        }

        return res.json({
            success: true,
            vehicle: { id: ctx.vehicle.id, identifier: ctx.vehicle.identifier, name: ctx.vehicle.name },
            orgFolder: ctx.orgFolder,
            date,
            raw: { stability: stabSummary, gps: gpsSummary, rotativo: rotSummary },
            processed: {
                sessions: sessions.map(s => ({
                    id: s.id,
                    startTime: s.startTime.toISOString(),
                    endTime: s.endTime?.toISOString() ?? null,
                    durationSec: s.endTime ? Math.round((s.endTime.getTime() - s.startTime.getTime()) / 1000) : null,
                })),
                events: events.slice(0, 500).map(e => ({
                    id: e.id,
                    timestamp: e.timestamp.toISOString(),
                    type: e.eventType,
                    severity: e.severity,
                    si: e.stabilityIndex,
                    sif: e.sif,
                    lat: e.latitude,
                    lon: e.longitude,
                    speed: e.speed,
                    sessionId: e.sessionId,
                })),
                eventsTotal: events.length,
            },
            suspectPoints,
            diff: {
                rawSuspectPointsCount: suspectPoints.length,
                bdEventsCount: events.length,
                orphansRawNotInBD: { count: orphans, sample: orphanSample },
                floatingBDNotInRaw: { count: floating, sample: floatingSample },
                windowSec: diffWindowSec,
            },
            logicalInconsistencies: inconsistenciesDetected,
        });
    } catch (error) {
        logger.error('[adminForensics] analyze error', error);
        return res.status(500).json({ success: false, error: 'Error interno en analyze' });
    }
});

/**
 * Helpers numéricos.
 */
function statsOf(arr: number[]): { count: number; min: number | null; max: number | null; avg: number | null; median: number | null } {
    if (arr.length === 0) return { count: 0, min: null, max: null, avg: null, median: null };
    const sorted = [...arr].sort((a, b) => a - b);
    const sum = sorted.reduce((a, b) => a + b, 0);
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 === 0 ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[mid]!;
    return { count: sorted.length, min: round(sorted[0]!, 4), max: round(sorted[sorted.length - 1]!, 4), avg: round(sum / sorted.length, 4), median: round(median, 4) };
}

function round(n: number, dec: number): number {
    const f = 10 ** dec;
    return Math.round(n * f) / f;
}

export default router;
