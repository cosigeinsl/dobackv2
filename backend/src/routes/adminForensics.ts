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
    {
        id: 'INCONS-06',
        title: 'VUELCO_LATERAL + DERIVA_PELIGROSA en direcciones opuestas',
        explanation: 'Un vehículo no puede volcar lateralmente hacia un lado y simultáneamente derivar hacia el contrario. El mismo eje de rotación (roll+yaw) debería compartir dirección.',
        triggeringTypes: [
            ['VUELCO_LATERAL_IZQUIERDA', 'DERIVA_PELIGROSA_DERECHA'],
            ['VUELCO_LATERAL_DERECHA', 'DERIVA_PELIGROSA_IZQUIERDA'],
        ],
        reference: 'detectado empíricamente 2026-04-20 en DOBACK024/16-abr eventos 23:54-55',
    },
    {
        id: 'INCONS-07',
        title: 'Evento combina dos lados a la vez',
        explanation: 'Cualquier combinación de _DERECHA y _IZQUIERDA en el mismo evento es físicamente imposible. El canonicalizador debería excluir estas combinaciones de raíz.',
        triggeringTypes: [
            ['VUELCO_LATERAL_DERECHA', 'VUELCO_LATERAL_IZQUIERDA'],
            ['DERIVA_PELIGROSA_DERECHA', 'DERIVA_PELIGROSA_IZQUIERDA'],
            ['CURVA_RAPIDA_DERECHA', 'CURVA_RAPIDA_IZQUIERDA'],
        ],
        reference: 'backend/src/utils/eventTypeCanonicalizer.ts:114-126 CONTRADICTION_GROUPS (verificar cumplimiento)',
    },
    {
        id: 'INCONS-08',
        title: 'Artefacto de sensor (cluster < 1s con extremos físicos)',
        explanation: 'Ráfaga corta (< 1s) con |roll| > 20° y |pitch| > 30° y |gy| > 150°/s es compatible con arranque del dispositivo, impacto sobre la carcasa o reinicialización del IMU — no una maniobra real del vehículo. El sistema no los filtra y genera eventos GRAVES falsos.',
        triggeringTypes: [],
        reference: 'caso 2026-04-16 09:42:42.700 → 09:42:44.700 (15 muestras consecutivas con pitch 29°→47°)',
    },
    {
        id: 'INCONS-09',
        title: 'Velocidad GPS imposible en camión de bomberos',
        explanation: 'GPS speed > 150 km/h en un camión de bomberos es dato corrupto (glitch del módulo GPS o corrupción del archivo). Debe filtrarse antes de alimentar cualquier cálculo derivado de velocidad.',
        triggeringTypes: [],
        reference: 'backend/src/config/thresholds.ts GPS_SPEEDS.MAX_VALID=200 demasiado permisivo para camión',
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
): Promise<{ vehicle: { identifier: string; name: string; id: string; organizationId: string }; orgFolder: string; baseDir: string } | null> {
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
 * Parsea la cadena `type` de un evento BD que puede venir como cualquier
 * combinación de: "VUELCO_LATERAL_IZQUIERDA,DERIVA_PELIGROSA_DERECHA,ZONA_INESTABLE".
 * Divide por coma / punto y coma / pipe / espacio, descarta vacíos.
 */
function parseEventTypeList(typeStr: string): string[] {
    if (!typeStr) return [];
    return String(typeStr).split(/[,;|\s]\s*/).map(s => s.trim()).filter(Boolean);
}

/**
 * Clasifica una muestra de estabilidad usando los mismos umbrales que el
 * EventDetectorWithGPS real (líneas 418-508). No incluye CURVA_RAPIDA ni
 * DERIVA direccional porque requieren Viterbi + turnDirection. Suficiente
 * para reconstruir lo que el detector DEBERÍA haber generado.
 */
function classifyMeasurement(m: {
    si: number; sif?: number | null; ax: number; ay: number;
    gx: number; gy: number; gz: number; roll: number; pitch: number;
}): string[] {
    const tipos: string[] = [];
    const { si, sif, ax, ay, gx, gz, roll } = m;

    if (typeof sif === 'number') {
        if (si > sif) {
            tipos.push('VUELCO_FRONTAL');
            if (sif < SIF_THRESHOLDS.CRITICAL) tipos.push('VUELCO_FRONTAL_CRITICO');
        } else if (si < sif) {
            if (ax > 0) tipos.push('VUELCO_LATERAL_DERECHA');
            else if (ax < 0) tipos.push('VUELCO_LATERAL_IZQUIERDA');
            else tipos.push('VUELCO_LATERAL');
        }
    } else {
        if (ax > 0) tipos.push('VUELCO_LATERAL_DERECHA');
        else if (ax < 0) tipos.push('VUELCO_LATERAL_IZQUIERDA');
        else tipos.push('VUELCO_LATERAL');
    }

    if (si < 0.17) tipos.push('VUELCO_CRITICO');
    if (si < 0.10 && (Math.abs(roll) > 10 || Math.abs(gx) > 30)) tipos.push('VUELCO_INMINENTE');
    if (Math.abs(gx) > 45) tipos.push('DERIVA_PELIGROSA');

    if (ay < -3.0) tipos.push(ay < -5.0 ? 'FRENADA_SEVERA' : 'FRENADA_BRUSCA');
    else if (ay > 3.0) tipos.push(ay > 5.0 ? 'ACELERACION_SEVERA' : 'ACELERACION_FUERTE');

    if (si < 0.30) tipos.push('RIESGO_VUELCO');
    if (Math.abs(gz) > 50) tipos.push('ZONA_INESTABLE');

    return tipos;
}

interface Episode {
    startTime: string;
    endTime: string;
    durationMs: number;
    sampleCount: number;
    peak: {
        timestamp: string;
        si: number;
        sif: number | null;
        severity: string;
        ax: number; ay: number;
        gx: number; gy: number; gz: number;
        roll: number; pitch: number;
    };
    tipos: string[];
    isLikelySensorArtifact: boolean;
}

/**
 * Agrupa muestras consecutivas con SI < LEVE_MAX (0.50) en episodios.
 * Un episodio termina cuando hay `gapMs` ms sin muestra baja. Descarta
 * episodios con menos de `minSamples` muestras o duración < `minDurationMs`.
 * Devuelve los top `maxEpisodes` ordenados por severidad (min SI del pico).
 */
function detectEpisodios(
    mediciones: Array<{ timestamp: Date; si: number; sif?: number | null; ax: number; ay: number; az: number; gx: number; gy: number; gz: number; roll: number; pitch: number }>,
    opts: { minSamples?: number; minDurationMs?: number; gapMs?: number; maxEpisodes?: number } = {}
): Episode[] {
    const minSamples = opts.minSamples ?? 3;
    const minDurationMs = opts.minDurationMs ?? 200;
    const gapMs = opts.gapMs ?? 300;
    const maxEpisodes = opts.maxEpisodes ?? 200;
    const threshold = SEVERITY_THRESHOLDS.LEVE.max;

    const episodes: Episode[] = [];
    let current: typeof mediciones = [];
    let lastTs: number | null = null;

    const flush = () => {
        if (current.length < minSamples) { current = []; return; }
        const first = current[0]!;
        const last = current[current.length - 1]!;
        const duration = last.timestamp.getTime() - first.timestamp.getTime();
        if (duration < minDurationMs && current.length < minSamples * 2) { current = []; return; }
        // Pico = muestra con SI mínimo
        const peakM = current.reduce((a, b) => (a.si <= b.si ? a : b));
        const tipos = classifyMeasurement(peakM);
        const artefacto =
            duration < 1500 &&
            current.length < 20 &&
            (Math.abs(peakM.roll) > 20 || Math.abs(peakM.pitch) > 30) &&
            Math.abs(peakM.gy) > 150;
        episodes.push({
            startTime: first.timestamp.toISOString(),
            endTime: last.timestamp.toISOString(),
            durationMs: duration,
            sampleCount: current.length,
            peak: {
                timestamp: peakM.timestamp.toISOString(),
                si: round(peakM.si, 4),
                sif: typeof peakM.sif === 'number' ? round(peakM.sif, 4) : null,
                severity: getSeverity(peakM.si),
                ax: round(peakM.ax, 2), ay: round(peakM.ay, 2),
                gx: round(peakM.gx, 2), gy: round(peakM.gy, 2), gz: round(peakM.gz, 2),
                roll: round(peakM.roll, 2), pitch: round(peakM.pitch, 2),
            },
            tipos,
            isLikelySensorArtifact: artefacto,
        });
        current = [];
    };

    for (const m of mediciones) {
        if (m.si < threshold) {
            const ts = m.timestamp.getTime();
            if (lastTs !== null && ts - lastTs > gapMs) flush();
            current.push(m);
            lastTs = ts;
        } else if (current.length > 0) {
            flush();
            lastTs = null;
        }
    }
    flush();

    return episodes.sort((a, b) => a.peak.si - b.peak.si).slice(0, maxEpisodes);
}

/**
 * Calcula un score de salud 0-100 del día analizado. Penaliza cada síntoma
 * detectado con un peso proporcional a su severidad.
 */
function calculateHealthScore(d: {
    orphans: number;
    floating: number;
    inconsistenciesActive: number;
    sensorArtifacts: number;
    impossibleSpeeds: number;
    jobsCompletedWithoutSessions: number;
    gpsCoveragePct: number | null;
}): { score: number; grade: 'A' | 'B' | 'C' | 'D' | 'F'; reasons: string[] } {
    let score = 100;
    const reasons: string[] = [];
    if (d.orphans > 0) {
        const penalty = Math.min(40, d.orphans * 1);
        score -= penalty;
        reasons.push(`${d.orphans} puntos raw sospechosos sin evento BD (-${penalty})`);
    }
    if (d.floating > 0) {
        const penalty = Math.min(20, d.floating * 2);
        score -= penalty;
        reasons.push(`${d.floating} eventos BD fuera del rango raw (-${penalty})`);
    }
    if (d.inconsistenciesActive > 0) {
        const penalty = d.inconsistenciesActive * 10;
        score -= penalty;
        reasons.push(`${d.inconsistenciesActive} inconsistencias lógicas activas (-${penalty})`);
    }
    if (d.sensorArtifacts > 0) {
        const penalty = Math.min(20, d.sensorArtifacts * 5);
        score -= penalty;
        reasons.push(`${d.sensorArtifacts} episodios compatibles con artefacto de sensor (-${penalty})`);
    }
    if (d.impossibleSpeeds > 0) {
        const penalty = Math.min(15, d.impossibleSpeeds * 3);
        score -= penalty;
        reasons.push(`${d.impossibleSpeeds} lecturas GPS > 150 km/h imposibles (-${penalty})`);
    }
    if (d.jobsCompletedWithoutSessions > 0) {
        const penalty = 25;
        score -= penalty;
        reasons.push(`${d.jobsCompletedWithoutSessions} archivos completaron sin crear sesiones (-${penalty})`);
    }
    if (d.gpsCoveragePct !== null && d.gpsCoveragePct < 60) {
        const penalty = Math.min(15, Math.round((60 - d.gpsCoveragePct) / 2));
        score -= penalty;
        reasons.push(`Cobertura GPS ${d.gpsCoveragePct.toFixed(1)}% < 60% (-${penalty})`);
    }
    score = Math.max(0, Math.min(100, Math.round(score)));
    const grade: 'A' | 'B' | 'C' | 'D' | 'F' =
        score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : score >= 40 ? 'D' : 'F';
    return { score, grade, reasons };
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
                const types = parseEventTypeList(ev.eventType);
                for (const combo of inc.triggeringTypes) {
                    if (combo.every(t => types.includes(t))) {
                        affectedEventIds.push(ev.id);
                        break;
                    }
                }
            }
            return { ...inc, affectedCount: affectedEventIds.length, affectedSample: affectedEventIds.slice(0, 10) };
        });

        // --- Episodios (agrupación de muestras consecutivas con SI<0.50) ---
        const episodios = stabResult
            ? detectEpisodios(stabResult.mediciones, { minSamples: 3, minDurationMs: 200, gapMs: 400, maxEpisodes: 200 })
            : [];
        const sensorArtifacts = episodios.filter(e => e.isLikelySensorArtifact);

        // --- Velocidades GPS imposibles (> 150 km/h en camión de bomberos) ---
        const impossibleSpeedSamples: Array<{ timestamp: string; speed: number; lat: number; lon: number }> = [];
        if (gpsResult) {
            for (const p of gpsResult.puntos) {
                if (p.speed > 150) {
                    if (impossibleSpeedSamples.length < 30) {
                        impossibleSpeedSamples.push({
                            timestamp: p.timestamp.toISOString(), speed: round(p.speed, 2),
                            lat: p.latitude, lon: p.longitude,
                        });
                    }
                }
            }
        }

        // --- Archivos ESTABILIDAD que COMPLETARON la ingesta pero sin crear sesiones ---
        const emptyCompletedJobs = await prisma.ingestionJob.findMany({
            where: {
                organizationId: ctx.vehicle.organizationId,
                vehicleId: ctx.vehicle.id,
                status: 'COMPLETED',
                fileType: 'ESTABILIDAD',
                sessionIds: { equals: [] },
                filePath: { contains: date.replace(/-/g, '') },
            },
            select: { filePath: true, completedAt: true },
            take: 10,
        }).catch(() => []);

        // --- Diff raw vs BD basado en EPISODIOS (honesto) ---
        // El detector real NO genera evento por cada punto SI<0.50 — solo para
        // episodios con min-samples + filtros. Comparar puntos sueltos contra
        // eventos BD daba muchos falsos "orphans". Ahora comparamos episodios:
        // un episodio es orphan si ningún evento BD cae dentro de [start-window,
        // end+window] y NO es artefacto de sensor (el detector real los filtra).
        const windowMs = diffWindowSec * 1000;
        let orphans = 0;
        const orphanSample: Array<Record<string, unknown>> = [];
        for (const ep of episodios) {
            if (ep.isLikelySensorArtifact) continue; // no se espera evento BD
            const startMs = new Date(ep.startTime).getTime();
            const endMs = new Date(ep.endTime).getTime();
            const hit = events.some(ev => {
                const t = ev.timestamp.getTime();
                return t >= startMs - windowMs && t <= endMs + windowMs;
            });
            if (!hit) {
                orphans++;
                if (orphanSample.length < 20) orphanSample.push({
                    startTime: ep.startTime,
                    endTime: ep.endTime,
                    durationMs: ep.durationMs,
                    sampleCount: ep.sampleCount,
                    peakSI: ep.peak.si,
                    peakSeverity: ep.peak.severity,
                    tipos: ep.tipos,
                });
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

        const inconsistenciesActive = inconsistenciesDetected.filter(i => i.affectedCount > 0).length;
        const gpsCoverage = gpsResult ? gpsResult.estadisticas.porcentajeValido : null;

        // --- Narrativa y concordancia entre archivos --------------------
        const headersByType = {} as Record<RawFileType, Array<{ datetime: string | null; sessionNum: number | null; lineNumber: number }>>;
        const rawTimestampsByType = {} as Record<RawFileType, Date[]>;
        for (const type of FILE_TYPES) {
            const dir = resolveTypeDir(ctx.baseDir, ctx.orgFolder, ctx.vehicle.identifier, type);
            if (!dir) { headersByType[type] = []; rawTimestampsByType[type] = []; continue; }
            const filesOfType = await findFilesForDay(dir, type, ctx.vehicle.identifier, date);
            const all: Array<{ datetime: string | null; sessionNum: number | null; lineNumber: number }> = [];
            const allTs: Date[] = [];
            for (const fp of filesOfType) {
                const hs = await extractHeadersFromFile(fp, type).catch(() => []);
                for (const h of hs) all.push({ datetime: h.datetime, sessionNum: h.sessionNum, lineNumber: h.lineNumber });
                // ESTABILIDAD no tiene timestamp por línea — los interpola el parser.
                if (type !== 'ESTABILIDAD') {
                    const ts = await readRawTimestamps(fp).catch(() => []);
                    allTs.push(...ts);
                }
            }
            headersByType[type] = all;
            rawTimestampsByType[type] = allTs;
        }
        const narrative = buildNarrativeAnalysis(stabResult, gpsResult, rotResult, headersByType, date, rawTimestampsByType);
        const health = calculateHealthScore({
            orphans,
            floating,
            inconsistenciesActive,
            sensorArtifacts: sensorArtifacts.length,
            impossibleSpeeds: impossibleSpeedSamples.length,
            jobsCompletedWithoutSessions: emptyCompletedJobs.length,
            gpsCoveragePct: gpsCoverage,
        });

        return res.json({
            success: true,
            vehicle: { id: ctx.vehicle.id, identifier: ctx.vehicle.identifier, name: ctx.vehicle.name },
            orgFolder: ctx.orgFolder,
            date,
            healthScore: health,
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
                    typesList: parseEventTypeList(e.eventType),
                    severity: e.severity,
                    si: e.stabilityIndex,
                    sif: e.sif,
                    lat: e.latitude,
                    lon: e.longitude,
                    speed: e.speed,
                    sessionId: e.sessionId,
                })),
                eventsTotal: events.length,
                emptyCompletedJobs: emptyCompletedJobs.map(j => ({
                    file: j.filePath.split('/').pop() ?? j.filePath,
                    completedAt: j.completedAt?.toISOString() ?? null,
                })),
            },
            suspectPoints,
            episodios: episodios.slice(0, topSuspects),
            episodiosTotal: episodios.length,
            sensorArtifacts,
            impossibleSpeeds: { count: impossibleSpeedSamples.length, sample: impossibleSpeedSamples },
            diff: {
                rawSuspectPointsCount: suspectPoints.length,
                bdEventsCount: events.length,
                episodiosCount: episodios.length,
                episodiosNoArtefacto: episodios.filter(e => !e.isLikelySensorArtifact).length,
                episodiosBySeverity: {
                    GRAVE: episodios.filter(e => !e.isLikelySensorArtifact && e.peak.si < SEVERITY_THRESHOLDS.GRAVE.max).length,
                    MODERADA: episodios.filter(e => !e.isLikelySensorArtifact && e.peak.si >= SEVERITY_THRESHOLDS.GRAVE.max && e.peak.si < SEVERITY_THRESHOLDS.MODERADA.max).length,
                    LEVE: episodios.filter(e => !e.isLikelySensorArtifact && e.peak.si >= SEVERITY_THRESHOLDS.MODERADA.max && e.peak.si < SEVERITY_THRESHOLDS.LEVE.max).length,
                },
                orphansRawNotInBD: { count: orphans, sample: orphanSample },
                floatingBDNotInRaw: { count: floating, sample: floatingSample },
                windowSec: diffWindowSec,
            },
            logicalInconsistencies: inconsistenciesDetected,
            narrative,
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

/**
 * Extrae las líneas de cabecera de un archivo raw.
 * Las cabeceras tienen el patrón `{TYPE};DD/MM/YYYY HH:MM:SS;DEVICE;Sesión:N;`
 * o `{TYPE};...;DEVICE;0;0` (variante ROTATIVO).
 *
 * Un archivo puede tener múltiples cabeceras si el dispositivo reinicia
 * sesión durante el día — cada una marca el comienzo de una nueva sesión
 * lógica dentro del mismo archivo. Mostrarlas revela cuántas sesiones
 * raw existen antes de que SessionDetectorV2 las agrupe o descarte.
 */
async function extractHeadersFromFile(filePath: string, type: RawFileType): Promise<Array<{
    lineNumber: number; raw: string; datetime: string | null; device: string | null; sessionNum: number | null;
}>> {
    const { createReadStream } = await import('fs');
    const readline = await import('readline');
    const prefix = `${type};`;
    const headers: Array<{ lineNumber: number; raw: string; datetime: string | null; device: string | null; sessionNum: number | null }> = [];
    let lineNumber = 0;

    await new Promise<void>((resolve, reject) => {
        const rl = readline.createInterface({ input: createReadStream(filePath), crlfDelay: Infinity });
        rl.on('line', (line) => {
            lineNumber++;
            if (!line.startsWith(prefix)) return;
            const parts = line.split(';');
            const dtMatch = parts[1]?.match(/(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/);
            let datetime: string | null = null;
            if (dtMatch) {
                const [, d, m, y, h, mm, s] = dtMatch;
                datetime = new Date(+y!, +m! - 1, +d!, +h!, +mm!, +s!).toISOString();
            }
            const device = (parts[2] ?? '').trim() || null;
            const sesMatch = (parts[3] ?? '').match(/Sesi[óo]n:(\d+)/i);
            const sessionNum = sesMatch ? parseInt(sesMatch[1]!, 10) : null;
            headers.push({ lineNumber, raw: line, datetime, device, sessionNum });
        });
        rl.on('close', () => resolve());
        rl.on('error', reject);
    });

    return headers;
}

/**
 * Lee TODOS los timestamps de un archivo raw (incluso líneas "sin señal"
 * que siguen trayendo fecha-hora). Así el análisis por sesión refleja el
 * comportamiento del dispositivo, no del parser validador: "última línea
 * GPS del día" cuenta aunque la línea no tuviera coordenadas.
 * Solo aplica a GPS/ROTATIVO/CAN (primera columna es DD/MM/YYYY HH:MM:SS).
 * ESTABILIDAD se sigue midiendo con los timestamps del parser (no tiene
 * timestamp por línea, los interpola desde marcadores).
 */
async function readRawTimestamps(filePath: string): Promise<Date[]> {
    const { createReadStream } = await import('fs');
    const readline = await import('readline');
    const out: Date[] = [];
    await new Promise<void>((resolve, reject) => {
        const rl = readline.createInterface({ input: createReadStream(filePath), crlfDelay: Infinity });
        rl.on('line', (line) => {
            const m = line.match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})(?:;|\s|$)/);
            if (m) {
                const [, d, mo, y, h, mm, s] = m;
                out.push(new Date(+y!, +mo! - 1, +d!, +h!, +mm!, +s!));
            }
        });
        rl.on('close', () => resolve());
        rl.on('error', reject);
    });
    return out;
}

/**
 * Distancia haversine entre dos puntos GPS en metros.
 */
function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000;
    const toRad = (d: number) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
}

/**
 * Construye el análisis narrativo de concordancia para un día de un vehículo.
 * Cruza GPS + ESTABILIDAD + ROTATIVO + cabeceras y produce observaciones tipo
 * "GPS tardó X min en adquirir fix", "gap GPS con rotativo activo", "sesiones
 * operativas detectadas", etc. Estilo CAUSA → CERTEZA.
 */
function buildNarrativeAnalysis(
    stab: ReturnType<typeof parseEstabilidadRobust> | null,
    gps: ReturnType<typeof parseGPSRobust> | null,
    rot: ReturnType<typeof parseRotativoRobust> | null,
    headersByType: Record<RawFileType, Array<{ datetime: string | null; sessionNum: number | null; lineNumber: number }>>,
    dateISO: string,
    rawTimestampsByType?: Record<RawFileType, Date[]>
): Record<string, unknown> {
    const narrative: string[] = [];
    const observations: Array<{ severity: 'info' | 'warning' | 'error'; title: string; detail: string }> = [];

    const stabMeds = stab?.mediciones ?? [];
    const gpsPts = gps?.puntos ?? [];
    const rotMeds = rot?.mediciones ?? [];

    const firstStab = stabMeds[0]?.timestamp ?? null;
    const lastStab = stabMeds[stabMeds.length - 1]?.timestamp ?? null;
    const firstGps = gpsPts[0]?.timestamp ?? null;
    const lastGps = gpsPts[gpsPts.length - 1]?.timestamp ?? null;
    const firstRot = rotMeds[0]?.timestamp ?? null;
    const lastRot = rotMeds[rotMeds.length - 1]?.timestamp ?? null;

    // -- 1. Concordancia de cabeceras entre tipos --------------------
    const headerConcordance: Array<{ sessionNum: number | null; gps: string | null; estabilidad: string | null; rotativo: string | null; can: string | null; maxDriftSec: number | null }> = [];
    const allSessions = new Set<number>();
    for (const t of FILE_TYPES) {
        for (const h of headersByType[t] ?? []) {
            if (typeof h.sessionNum === 'number') allSessions.add(h.sessionNum);
        }
    }
    for (const sn of Array.from(allSessions).sort((a, b) => a - b)) {
        const per: Partial<Record<RawFileType, string | null>> = {};
        for (const t of FILE_TYPES) {
            per[t] = headersByType[t]?.find(h => h.sessionNum === sn)?.datetime ?? null;
        }
        const times = Object.values(per).filter((v): v is string => !!v).map(v => new Date(v).getTime());
        const drift = times.length >= 2 ? (Math.max(...times) - Math.min(...times)) / 1000 : null;
        headerConcordance.push({
            sessionNum: sn,
            gps: per.GPS ?? null,
            estabilidad: per.ESTABILIDAD ?? null,
            rotativo: per.ROTATIVO ?? null,
            can: per.CAN ?? null,
            maxDriftSec: drift,
        });
        if (drift !== null && drift > 5) {
            observations.push({
                severity: 'warning',
                title: `Sesión ${sn}: cabeceras desalineadas ${drift.toFixed(0)}s entre archivos`,
                detail: `Los 4 archivos marcan inicio de Sesión ${sn} pero con desvío de ${drift.toFixed(0)}s. En dispositivo sano arrancan a la vez (< 2s). Puede indicar que un módulo del firmware arrancó más tarde que los otros.`,
            });
        }
    }

    // -- 2. Concordancia de fin de archivos -------------------------
    const endTimes = { gps: lastGps, estabilidad: lastStab, rotativo: lastRot };
    const endTimestamps = Object.values(endTimes).filter((v): v is Date => v instanceof Date).map(d => d.getTime());
    let endDriftSec: number | null = null;
    if (endTimestamps.length >= 2) {
        endDriftSec = (Math.max(...endTimestamps) - Math.min(...endTimestamps)) / 1000;
        if (endDriftSec > 120) {
            const pairs: Array<[string, Date | null]> = [['GPS', lastGps], ['ESTABILIDAD', lastStab], ['ROTATIVO', lastRot]];
            const sorted = pairs.filter((p): p is [string, Date] => p[1] instanceof Date).sort((a, b) => a[1].getTime() - b[1].getTime());
            const first = sorted[0]!;
            const last = sorted[sorted.length - 1]!;
            observations.push({
                severity: 'warning',
                title: `Archivos no terminan a la vez (desvío ${Math.round(endDriftSec / 60)} min)`,
                detail: `${first[0]} acaba a ${first[1].toISOString().substring(11, 19)} pero ${last[0]} sigue grabando hasta ${last[1].toISOString().substring(11, 19)}. Si el vehículo se apagó, los 3 módulos deberían cerrar a la vez.`,
            });
        }
    }

    // -- 3. Tiempo de adquisición GPS (desde arranque) --------------
    let gpsAcquisitionSec: number | null = null;
    if (firstStab && firstGps) {
        const firstValidGps = gpsPts.find(p => p.speed >= 0 && Number.isFinite(p.latitude) && p.satellites >= 4);
        if (firstValidGps) {
            gpsAcquisitionSec = (firstValidGps.timestamp.getTime() - firstStab.getTime()) / 1000;
            if (gpsAcquisitionSec > 60) {
                observations.push({
                    severity: 'info',
                    title: `GPS tardó ${Math.round(gpsAcquisitionSec / 60)} min en adquirir señal desde el arranque`,
                    detail: `Estabilidad empezó a las ${firstStab.toISOString().substring(11, 19)} pero primer fix GPS válido (≥4 sats) fue a las ${firstValidGps.timestamp.toISOString().substring(11, 19)}. Normal si el vehículo arrancó en parque cerrado; revisar si > 10 min de forma repetida.`,
                });
            }
        }
    }

    // -- 4. Sesiones operativas desde ROTATIVO (transiciones 0→1→0) --
    interface OperationalRun {
        startISO: string;
        endISO: string;
        durationSec: number;
        samples: number;
    }
    const operationalRuns: OperationalRun[] = [];
    if (rotMeds.length > 0) {
        let runStart: Date | null = null;
        let runStartSamples = 0;
        for (let i = 0; i < rotMeds.length; i++) {
            const r = rotMeds[i]!;
            const on = r.state === '1';
            if (on && runStart === null) {
                runStart = r.timestamp;
                runStartSamples = i;
            } else if (!on && runStart !== null) {
                const prev = rotMeds[i - 1]!;
                operationalRuns.push({
                    startISO: runStart.toISOString(),
                    endISO: prev.timestamp.toISOString(),
                    durationSec: (prev.timestamp.getTime() - runStart.getTime()) / 1000,
                    samples: i - runStartSamples,
                });
                runStart = null;
            }
        }
        if (runStart !== null) {
            const last = rotMeds[rotMeds.length - 1]!;
            operationalRuns.push({
                startISO: runStart.toISOString(),
                endISO: last.timestamp.toISOString(),
                durationSec: (last.timestamp.getTime() - runStart.getTime()) / 1000,
                samples: rotMeds.length - runStartSamples,
            });
        }
    }

    // -- 5. GPS sin señal mientras ROTATIVO=1 (emergencia sin posición) --
    const gpsOutagesDuringRot: Array<{ startISO: string; endISO: string; durationSec: number }> = [];
    if (rotMeds.length > 0 && gpsPts.length > 0) {
        const gpsValidTimes = gpsPts.filter(p => Number.isFinite(p.latitude) && p.satellites >= 4).map(p => p.timestamp.getTime()).sort((a, b) => a - b);
        for (const run of operationalRuns) {
            if (run.durationSec < 30) continue;
            const start = new Date(run.startISO).getTime();
            const end = new Date(run.endISO).getTime();
            const gpsInRun = gpsValidTimes.filter(t => t >= start && t <= end);
            if (gpsInRun.length === 0) {
                gpsOutagesDuringRot.push({ startISO: run.startISO, endISO: run.endISO, durationSec: run.durationSec });
                continue;
            }
            let maxGap = 0;
            let gapStart = start;
            let gapEnd = start;
            for (let i = 0; i < gpsInRun.length; i++) {
                const prev = i === 0 ? start : gpsInRun[i - 1]!;
                const gap = gpsInRun[i]! - prev;
                if (gap > maxGap) {
                    maxGap = gap;
                    gapStart = prev;
                    gapEnd = gpsInRun[i]!;
                }
            }
            const tailGap = end - gpsInRun[gpsInRun.length - 1]!;
            if (tailGap > maxGap) {
                maxGap = tailGap;
                gapStart = gpsInRun[gpsInRun.length - 1]!;
                gapEnd = end;
            }
            if (maxGap > 60000) {
                gpsOutagesDuringRot.push({
                    startISO: new Date(gapStart).toISOString(),
                    endISO: new Date(gapEnd).toISOString(),
                    durationSec: maxGap / 1000,
                });
            }
        }
        if (gpsOutagesDuringRot.length > 0) {
            observations.push({
                severity: 'warning',
                title: `${gpsOutagesDuringRot.length} gap(s) GPS durante rotativo activo`,
                detail: `Detectados tramos de emergencia (rotativo=1) con GPS sin fix válido > 60s. Posible pérdida de señal urbana o antena desconectada durante la intervención.`,
            });
        }
    }

    // -- 6. Recorrido GPS --------------------------------------------
    let totalKm = 0;
    let movingSec = 0;
    let stoppedSec = 0;
    let speedMaxKmh = 0;
    let firstMovementTs: Date | null = null;
    if (gpsPts.length > 1) {
        for (let i = 1; i < gpsPts.length; i++) {
            const a = gpsPts[i - 1]!;
            const b = gpsPts[i]!;
            if (!Number.isFinite(a.latitude) || !Number.isFinite(b.latitude)) continue;
            const dMeters = haversineMeters(a.latitude, a.longitude, b.latitude, b.longitude);
            const dtSec = (b.timestamp.getTime() - a.timestamp.getTime()) / 1000;
            if (dtSec <= 0 || dtSec > 60) continue;
            totalKm += dMeters / 1000;
            if (b.speed > 2) {
                movingSec += dtSec;
                if (firstMovementTs === null) firstMovementTs = b.timestamp;
            } else {
                stoppedSec += dtSec;
            }
            if (b.speed > speedMaxKmh) speedMaxKmh = b.speed;
        }
    }
    const tripSummary = {
        totalKm: round(totalKm, 2),
        movingSec: Math.round(movingSec),
        stoppedSec: Math.round(stoppedSec),
        speedMaxKmh: round(speedMaxKmh, 1),
        firstMovementISO: firstMovementTs ? firstMovementTs.toISOString() : null,
        timeToFirstMovementMin: firstMovementTs && firstStab
            ? round((firstMovementTs.getTime() - firstStab.getTime()) / 60000, 1)
            : null,
    };
    if (tripSummary.timeToFirstMovementMin !== null && tripSummary.timeToFirstMovementMin > 5) {
        observations.push({
            severity: 'info',
            title: `El vehículo tardó ${tripSummary.timeToFirstMovementMin} min desde encendido hasta empezar a moverse`,
            detail: `Primer movimiento detectado (velocidad > 2 km/h) a ${firstMovementTs?.toISOString().substring(11, 19)}. Compatible con pre-arranque en parque o espera antes de salir.`,
        });
    }

    // -- 7. Generar narrativa en lenguaje de negocio -----------------
    const fmtHour = (d: Date | null) => (d ? d.toISOString().substring(11, 19) : '—');
    const fmtDuration = (sec: number) => {
        const h = Math.floor(sec / 3600); const m = Math.floor((sec % 3600) / 60);
        return h > 0 ? `${h}h ${m}min` : `${m}min`;
    };
    const activeMin = operationalRuns.reduce((a, r) => a + r.durationSec, 0) / 60;
    narrative.push(
        `El día ${dateISO} el vehículo arrancó a las ${fmtHour(firstStab)} y dejó de registrar a las ${fmtHour(lastStab)} — jornada de ${fmtDuration(lastStab && firstStab ? (lastStab.getTime() - firstStab.getTime()) / 1000 : 0)}.`
    );
    if (firstMovementTs) {
        narrative.push(
            `El recorrido empezó a las ${fmtHour(firstMovementTs)} (${tripSummary.timeToFirstMovementMin} min tras el encendido). Se recorrieron ${tripSummary.totalKm} km con velocidad máxima ${tripSummary.speedMaxKmh} km/h; en movimiento ${fmtDuration(tripSummary.movingSec)}, parado ${fmtDuration(tripSummary.stoppedSec)}.`
        );
    } else {
        narrative.push('El GPS no registró movimiento en toda la jornada (velocidad ≤ 2 km/h).');
    }
    narrative.push(
        `El rotativo se activó ${operationalRuns.length} vez${operationalRuns.length === 1 ? '' : 'es'} totalizando ${fmtDuration(Math.round(activeMin * 60))} de emergencia.${operationalRuns.length > 0 ? ' Activaciones: ' + operationalRuns.slice(0, 5).map(r => `${fmtHour(new Date(r.startISO))} (${fmtDuration(r.durationSec)})`).join(', ') : ''}`
    );
    if (endDriftSec !== null && endDriftSec > 120) {
        narrative.push(`ATENCIÓN: los archivos no cierran a la misma hora (desvío ${Math.round(endDriftSec / 60)} min entre GPS/ESTABILIDAD/ROTATIVO). Apuntaría a que algún módulo siguió grabando solo tras el apagado.`);
    }
    if (gpsAcquisitionSec !== null && gpsAcquisitionSec > 60) {
        narrative.push(`El GPS tardó ${Math.round(gpsAcquisitionSec / 60)} min en adquirir señal tras el encendido — normal si el vehículo arrancó en parque cubierto.`);
    }

    // -- 8. ANÁLISIS POR SESIÓN (como lo hacen los compañeros) -------
    // Para cada sesión marcada por el dispositivo, calcular inicio/fin de
    // cada archivo dentro de esa sesión + desfases + gaps cabecera→dato.
    const sessionAnalysis: Array<Record<string, unknown>> = [];
    if (allSessions.size > 0) {
        const sessionsSorted = Array.from(allSessions).sort((a, b) => a - b);
        for (let idx = 0; idx < sessionsSorted.length; idx++) {
            const sn = sessionsSorted[idx]!;
            const nextSn = sessionsSorted[idx + 1];
            const perType: Record<string, { headerISO: string | null; firstDataISO: string | null; lastDataISO: string | null; headerToFirstDataSec: number | null; samples: number }> = {};

            const rangeStartForSession = (type: RawFileType): Date | null => {
                const h = headersByType[type]?.find(x => x.sessionNum === sn);
                return h?.datetime ? new Date(h.datetime) : null;
            };
            const rangeEndForSession = (type: RawFileType): Date | null => {
                if (nextSn === undefined) return null;
                const h = headersByType[type]?.find(x => x.sessionNum === nextSn);
                return h?.datetime ? new Date(h.datetime) : null;
            };

            const assignStats = (type: RawFileType, times: Date[]) => {
                const headerStart = rangeStartForSession(type);
                const headerEndNext = rangeEndForSession(type);
                const filtered = times.filter(t => {
                    if (!headerStart) return false;
                    const tMs = t.getTime();
                    if (tMs < headerStart.getTime() - 5000) return false;
                    if (headerEndNext && tMs >= headerEndNext.getTime()) return false;
                    return true;
                });
                const first = filtered[0] ?? null;
                const last = filtered[filtered.length - 1] ?? null;
                const headerToFirstDataSec = headerStart && first
                    ? Math.round((first.getTime() - headerStart.getTime()) / 1000)
                    : null;
                perType[type] = {
                    headerISO: headerStart?.toISOString() ?? null,
                    firstDataISO: first?.toISOString() ?? null,
                    lastDataISO: last?.toISOString() ?? null,
                    headerToFirstDataSec,
                    samples: filtered.length,
                };
            };

            // ESTABILIDAD: usa timestamps del parser (interpola desde marcadores,
            // no hay fecha por línea cruda). Para GPS/ROTATIVO/CAN usamos timestamps
            // RAW de cada línea (incluso "sin señal") para que el análisis de
            // inicio/fin coincida con lo que el dispositivo realmente grabó.
            assignStats('ESTABILIDAD', stabMeds.map(m => m.timestamp));
            assignStats('GPS', rawTimestampsByType?.GPS ?? gpsPts.map(p => p.timestamp));
            assignStats('ROTATIVO', rawTimestampsByType?.ROTATIVO ?? rotMeds.map(m => m.timestamp));
            assignStats('CAN', rawTimestampsByType?.CAN ?? []);

            const endTimes: Record<string, number> = {};
            for (const t of ['ESTABILIDAD', 'GPS', 'ROTATIVO'] as const) {
                const end = perType[t]?.lastDataISO;
                if (end) endTimes[t] = new Date(end).getTime();
            }
            const endVals = Object.values(endTimes);
            const sessEndDriftSec = endVals.length >= 2 ? Math.round((Math.max(...endVals) - Math.min(...endVals)) / 1000) : null;

            const headerVals = (['ESTABILIDAD', 'GPS', 'ROTATIVO', 'CAN'] as const)
                .map(t => perType[t]?.headerISO)
                .filter((v): v is string => !!v)
                .map(v => new Date(v).getTime());
            const sessHeaderDriftSec = headerVals.length >= 2 ? Math.round((Math.max(...headerVals) - Math.min(...headerVals)) / 1000) : null;

            // Rotativo ON dentro de la sesión
            const sessRotOps = operationalRuns.filter(r => {
                const rs = new Date(r.startISO).getTime();
                const sessStart = perType.ROTATIVO?.headerISO ? new Date(perType.ROTATIVO.headerISO).getTime() : null;
                const sessEnd = perType.ROTATIVO?.lastDataISO ? new Date(perType.ROTATIVO.lastDataISO).getTime() : null;
                return sessStart !== null && sessEnd !== null && rs >= sessStart && rs <= sessEnd;
            });

            // GPS outages durante rotativo de la sesión
            const sessGpsOutages = gpsOutagesDuringRot.filter(g => {
                const gs = new Date(g.startISO).getTime();
                const sessStart = perType.GPS?.headerISO ? new Date(perType.GPS.headerISO).getTime() : null;
                const sessEnd = perType.GPS?.lastDataISO ? new Date(perType.GPS.lastDataISO).getTime() : null;
                return sessStart !== null && sessEnd !== null && gs >= sessStart && gs <= sessEnd;
            });

            const sessObs: Array<{ severity: 'info' | 'warning' | 'error'; text: string }> = [];
            if (sessEndDriftSec !== null && sessEndDriftSec > 60) {
                const diffs = (['ESTABILIDAD', 'GPS', 'ROTATIVO'] as const).map(t => {
                    const e = perType[t]?.lastDataISO;
                    return e ? `${t} termina ${new Date(e).toISOString().substring(11, 19)}` : null;
                }).filter(Boolean).join(' · ');
                sessObs.push({
                    severity: 'warning',
                    text: `Los archivos NO terminan a la vez (desvío ${Math.round(sessEndDriftSec / 60)}m ${sessEndDriftSec % 60}s). ${diffs}.`,
                });
            }
            for (const t of ['ESTABILIDAD', 'GPS', 'ROTATIVO'] as const) {
                const gap = perType[t]?.headerToFirstDataSec;
                if (gap !== null && gap !== undefined && gap > 30) {
                    sessObs.push({
                        severity: 'info',
                        text: `${t}: ${gap}s entre cabecera (${perType[t].headerISO?.substring(11, 19)}) y primer registro real. Posible retraso de arranque del módulo.`,
                    });
                }
            }
            if (sessGpsOutages.length > 0) {
                sessObs.push({
                    severity: 'warning',
                    text: `${sessGpsOutages.length} tramo(s) con rotativo ON sin señal GPS dentro de esta sesión — posible sombra urbana o antena desconectada.`,
                });
            }

            sessionAnalysis.push({
                sessionNum: sn,
                perType,
                headerDriftSec: sessHeaderDriftSec,
                endDriftSec: sessEndDriftSec,
                rotativeOps: sessRotOps,
                rotativeActiveSec: Math.round(sessRotOps.reduce((a, r) => a + r.durationSec, 0)),
                gpsOutagesDuringRot: sessGpsOutages,
                observations: sessObs,
            });
        }
    }

    return {
        explanation: 'Este resumen analiza los 4 archivos raw originales (GPS / ESTABILIDAD / ROTATIVO / CAN) que subió el dispositivo del vehículo durante el día. Se compara cuándo empieza y termina cada archivo, cuándo el vehículo se mueve, cuándo está el rotativo encendido (emergencias) y si hay desajustes entre lo que debería pasar y lo que pasó.',
        ranges: {
            estabilidad: { first: firstStab?.toISOString() ?? null, last: lastStab?.toISOString() ?? null },
            gps: { first: firstGps?.toISOString() ?? null, last: lastGps?.toISOString() ?? null },
            rotativo: { first: firstRot?.toISOString() ?? null, last: lastRot?.toISOString() ?? null },
            endDriftSec: endDriftSec !== null ? Math.round(endDriftSec) : null,
        },
        headerConcordance,
        gpsAcquisitionSec: gpsAcquisitionSec !== null ? Math.round(gpsAcquisitionSec) : null,
        operationalRuns,
        operationalRunsCount: operationalRuns.length,
        operationalRunsTotalSec: Math.round(operationalRuns.reduce((a, r) => a + r.durationSec, 0)),
        gpsOutagesDuringRot,
        trip: tripSummary,
        observations,
        narrative,
        sessionAnalysis,
    };
}

const byTimestampQuerySchema = listQuerySchema.extend({
    type: z.enum(['GPS', 'ESTABILIDAD', 'ROTATIVO', 'CAN']),
    timestamp: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/, 'timestamp debe ser ISO-8601'),
    windowSec: z.coerce.number().int().min(1).max(120).default(5),
});

/**
 * Parsea un timestamp de la primera columna del archivo raw (si lo hay).
 * ESTABILIDAD: solo `HH:MM:SS` en líneas marcador + interpolación → no hay timestamp por línea.
 * GPS: primer campo es `DD/MM/YYYY HH:MM:SS` o `HH:MM:SS`.
 * ROTATIVO: primer campo es `DD/MM/YYYY HH:MM:SS`.
 * Para ESTABILIDAD usamos el approach: leer todo el archivo con el parser y buscar por timestamp.
 */
async function findRawByTimestamp(
    ctx: { vehicle: { identifier: string }; orgFolder: string; baseDir: string },
    date: string,
    type: RawFileType,
    targetMs: number,
    windowMs: number
): Promise<{ sources: string[]; lines: Array<{ absoluteIndex: number; source: string; text: string; matchesWindow: boolean; parsedTimestamp: string | null }> } | null> {
    const dir = resolveTypeDir(ctx.baseDir, ctx.orgFolder, ctx.vehicle.identifier, type);
    if (!dir) return null;
    const files = await findFilesForDay(dir, type, ctx.vehicle.identifier, date);
    if (files.length === 0) return null;

    const { createReadStream } = await import('fs');
    const readline = await import('readline');

    // ESTABILIDAD: líneas son datos interpolados a 10Hz desde marcadores HH:MM:SS.
    // Mantenemos un "current date" que arranca en la cabecera y avanza con rollover.
    const baseDate = new Date(`${date}T00:00:00.000Z`);
    const result: Array<{ absoluteIndex: number; source: string; text: string; matchesWindow: boolean; parsedTimestamp: string | null }> = [];
    const sources: string[] = [];
    let absoluteIndex = 0;

    for (const file of files) {
        const sourceName = path.basename(file);
        sources.push(sourceName);
        let currentDate: Date = new Date(baseDate);
        let lastMarker: Date | null = null;
        let linesFromMarker = 0;

        await new Promise<void>((resolve, reject) => {
            const rl = readline.createInterface({ input: createReadStream(file), crlfDelay: Infinity });
            rl.on('line', (text) => {
                absoluteIndex++;
                let lineTs: Date | null = null;

                if (type === 'ESTABILIDAD') {
                    const header = text.match(/^ESTABILIDAD;(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/);
                    if (header) {
                        const [, d, m, y, h, mm, s] = header;
                        currentDate = new Date(+y!, +m! - 1, +d!);
                        lastMarker = new Date(+y!, +m! - 1, +d!, +h!, +mm!, +s!);
                        linesFromMarker = 0;
                    } else {
                        const marker = text.match(/^(\d{2}):(\d{2}):(\d{2})$/);
                        if (marker && lastMarker) {
                            const [, h, mm, s] = marker;
                            const nuevo = new Date(currentDate);
                            nuevo.setHours(+h!, +mm!, +s!, 0);
                            while (nuevo.getTime() < lastMarker.getTime()) nuevo.setDate(nuevo.getDate() + 1);
                            currentDate = new Date(nuevo.getFullYear(), nuevo.getMonth(), nuevo.getDate());
                            lastMarker = nuevo;
                            linesFromMarker = 0;
                        } else if (lastMarker && text.includes(';')) {
                            lineTs = new Date(lastMarker.getTime() + linesFromMarker * 100);
                            linesFromMarker++;
                        }
                    }
                } else if (type === 'GPS') {
                    const m = text.match(/^(?:\d{2}\/\d{2}\/\d{4}\s+)?(\d{2}):(\d{2}):(\d{2})(?:;|$)/);
                    const dateMatch = text.match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/);
                    if (dateMatch) {
                        const [, d, mo, y, h, mm, s] = dateMatch;
                        lineTs = new Date(+y!, +mo! - 1, +d!, +h!, +mm!, +s!);
                    } else if (m) {
                        const [, h, mm, s] = m;
                        const nuevo = new Date(currentDate);
                        nuevo.setHours(+h!, +mm!, +s!, 0);
                        lineTs = nuevo;
                    }
                } else if (type === 'ROTATIVO') {
                    const dateMatch = text.match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/);
                    if (dateMatch) {
                        const [, d, mo, y, h, mm, s] = dateMatch;
                        lineTs = new Date(+y!, +mo! - 1, +d!, +h!, +mm!, +s!);
                    }
                } else if (type === 'CAN') {
                    const dateMatch = text.match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/);
                    if (dateMatch) {
                        const [, d, mo, y, h, mm, s] = dateMatch;
                        lineTs = new Date(+y!, +mo! - 1, +d!, +h!, +mm!, +s!);
                    }
                }

                const lineTsMs = lineTs ? lineTs.getTime() : null;
                const matchesWindow = lineTsMs !== null && Math.abs(lineTsMs - targetMs) <= windowMs;
                if (matchesWindow) {
                    result.push({
                        absoluteIndex: absoluteIndex - 1,
                        source: sourceName,
                        text,
                        matchesWindow: true,
                        parsedTimestamp: lineTs ? lineTs.toISOString() : null,
                    });
                }
            });
            rl.on('close', () => resolve());
            rl.on('error', reject);
        });
    }

    return { sources, lines: result };
}

/**
 * GET /api/admin/forensics/raw-by-timestamp?vehicleId=UUID&date=YYYY-MM-DD&type=ESTABILIDAD&timestamp=ISO&windowSec=5
 *
 * Devuelve las líneas del archivo raw cuyo timestamp parseado cae dentro
 * de ±windowSec respecto al timestamp pedido. Sirve para que la UI muestre
 * las líneas RAW que dispararon un evento BD o un episodio raw.
 */
router.get('/raw-by-timestamp', async (req, res) => {
    const parsed = byTimestampQuerySchema.safeParse(req.query);
    if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.errors[0]?.message ?? 'Parámetros inválidos' });
    }
    const { vehicleId, date, type, timestamp, windowSec } = parsed.data;
    const targetMs = new Date(timestamp).getTime();
    if (!Number.isFinite(targetMs)) {
        return res.status(400).json({ success: false, error: 'timestamp inválido' });
    }
    try {
        const ctx = await resolveVehicleRawContext(vehicleId, req.orgId!, req.user!.role);
        if (!ctx) return res.status(404).json({ success: false, error: 'Vehículo no encontrado en la organización' });
        const result = await findRawByTimestamp(ctx, date, type, targetMs, windowSec * 1000);
        if (!result) return res.json({ success: true, type, timestamp, windowSec, sources: [], lines: [] });
        return res.json({ success: true, type, timestamp, windowSec, sources: result.sources, lines: result.lines });
    } catch (error) {
        logger.error('[adminForensics] raw-by-timestamp error', error);
        return res.status(500).json({ success: false, error: 'Error interno buscando por timestamp' });
    }
});

/**
 * GET /api/admin/forensics/headers?vehicleId=UUID&date=YYYY-MM-DD
 *
 * Devuelve las líneas de cabecera de cada archivo raw del día (4 tipos).
 * Sirve para ver cuántas sesiones raw existen en cada archivo antes de
 * que el pipeline las agrupe / descarte.
 */
router.get('/headers', async (req, res) => {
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
                perType[type] = { files: [], totalHeaders: 0 };
                continue;
            }
            const files = await findFilesForDay(dir, type, ctx.vehicle.identifier, date);
            const filesWithHeaders = await Promise.all(files.map(async (filePath) => {
                const headers = await extractHeadersFromFile(filePath, type).catch(() => []);
                return { name: path.basename(filePath), headers };
            }));
            perType[type] = {
                files: filesWithHeaders,
                totalHeaders: filesWithHeaders.reduce((a, f) => a + f.headers.length, 0),
            };
        }

        return res.json({
            success: true,
            vehicle: { id: ctx.vehicle.id, identifier: ctx.vehicle.identifier, name: ctx.vehicle.name },
            date,
            headers: perType,
        });
    } catch (error) {
        logger.error('[adminForensics] headers error', error);
        return res.status(500).json({ success: false, error: 'Error interno leyendo cabeceras' });
    }
});

export default router;
