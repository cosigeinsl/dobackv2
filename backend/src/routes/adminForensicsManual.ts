/**
 * Forensic Manual Upload — análisis in-memory de archivos raw del plan TP-DBHM-2026-001.
 *
 * El usuario sube GPS + ESTABILIDAD (opcional CAN / ROTATIVO) de una prueba de
 * campo, y el backend devuelve métricas automáticas por sesión para rellenar el
 * checklist TP-DBHM. No persiste nada en BD — pura validación forense de
 * cumplimiento del plan de pruebas.
 *
 * ADMIN-only. Los archivos van en memoria (max 200 MB cada uno) y se descartan
 * tras el análisis.
 */

import { Router } from 'express';
import multer from 'multer';
import { promises as fs } from 'fs';
import path from 'path';
import { z } from 'zod';
import { logger } from '../utils/logger';
import { prisma } from '../lib/prisma';
import { getDatosDobackPath } from '../config/paths';
import { parseEstabilidadRobust, StabilityMeasurement } from '../services/parsers/RobustStabilityParser';
import { parseGPSRobust, GPSPoint } from '../services/parsers/RobustGPSParser';
import { parseRotativoRobust, RotativoMeasurement } from '../services/parsers/RobustRotativoParser';

const FORENSIC_TESTS_SUBDIR = 'forensic-tests';

const router: Router = Router();

router.use((req, res, next) => {
    const role = req.user?.role;
    if (role !== 'ADMIN' && role !== 'GLOBAL_ADMIN') {
        return res.status(403).json({ success: false, error: 'ADMIN only' });
    }
    next();
});

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 200 * 1024 * 1024, files: 4 },
});

const uploadFields = upload.fields([
    { name: 'estabilidad', maxCount: 1 },
    { name: 'gps', maxCount: 1 },
    { name: 'rotativo', maxCount: 1 },
    { name: 'can', maxCount: 1 },
]);

// Umbrales del plan TP-DBHM-2026-001 §⑨
const THRESHOLDS = {
    deltaIgnitionSec: 2,
    deltaEndSec: 2,
    deltaDurationSec: 3,
    coherenceTripMarkersSec: 5,
    gapMaxSec: 5,
    gapCumulativePct: 2,
    eventLatencyMs: 500,
    gpsCep50m: 2.5,
    canFrameLossPct: 0.1,
} as const;

interface SessionHeader {
    sessionNum: number;
    headerTs: Date;
    sourceOffset: number;
}

interface SessionReport {
    sessionNum: number;
    headerIso: string;
    stability: StabilityStats | null;
    gps: GpsStats | null;
    rotativo: RotativoStats | null;
    detectedEvents: DetectedEvent[];
    autoChecks: AutoCheck[];
    artifacts: SessionArtifacts;
}

interface DetectedEvent {
    timestampIso: string;
    types: string[];
    severity: 'GRAVE' | 'MODERADA' | 'LEVE';
    siPeak: number;
    sifPeak: number | null;
    rollPeak: number;
    pitchPeak: number;
    durationMs: number;
    sampleCount: number;
}

interface RotativoStats {
    firstIso: string;
    lastIso: string;
    samples: number;
    transitions: Array<{ iso: string; from: string; to: string }>;
    transitionsCount: number;
    onPeriods: Array<{ startIso: string; endIso: string; durationSec: number }>;
    onTotalSec: number;
    spuriousCount: number; // pulsos ON con duración < 1 s (sospechosos)
    finalState: string;
}

interface StabilityStats {
    firstIso: string;
    lastIso: string;
    samples: number;
    durationSec: number;
    gapMaxSec: number;
    gapCumulativeSec: number;
    monotonicityInversions: number;
    duplicateTimestamps: number;
    siMean: number;
    siMin: number;
    siMax: number;
    marcadoresDetectados: number;
}

interface GpsStats {
    firstIso: string;
    lastIso: string;
    samples: number;
    fixedSamples: number;
    fixRatioPct: number;
    firstFixIso: string | null;
    ttfSec: number | null;
    coldStart: boolean;
    outages: Array<{ startIso: string; endIso: string; durationSec: number }>;
    cep50m: number | null;
    maxSpeedKmh: number | null;
}

interface AutoCheck {
    id: string;
    label: string;
    threshold: string;
    value: string | number | null;
    passed: 'pass' | 'fail' | 'na' | 'manual';
    section: string;
}

interface SessionArtifacts {
    coldStart: boolean;
    reset: boolean;
    crossMidnight: boolean;
    dstChange: boolean;
}

/**
 * Detecta cabeceras `TYPE;dd/mm/yyyy HH:MM:SS;DEVICE;Sesión:N` en un buffer.
 * Devuelve una por cada cabecera encontrada, con offset de línea inicial.
 */
function extractSessionHeaders(buffer: Buffer, expectedType: 'ESTABILIDAD' | 'GPS' | 'ROTATIVO'): SessionHeader[] {
    const content = buffer.toString('utf-8').replace(/\0/g, '');
    const lines = content.split('\n');
    const headers: SessionHeader[] = [];
    const prefix = `${expectedType};`;
    // Ambos separadores: espacio (ESTABILIDAD/GPS) o guion (ROTATIVO)
    const re = /;(\d{2})\/(\d{2})\/(\d{4})[\s-](\d{2}):(\d{2}):(\d{2});[^;]*;Sesi[óo]n:(\d+)/;
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line.startsWith(prefix)) continue;
        const match = line.match(re);
        if (!match) continue;
        const [, dd, mm, yyyy, hh, mi, ss, sessionNum] = match;
        const ts = new Date(parseInt(yyyy), parseInt(mm) - 1, parseInt(dd), parseInt(hh), parseInt(mi), parseInt(ss));
        headers.push({
            sessionNum: parseInt(sessionNum),
            headerTs: ts,
            sourceOffset: i,
        });
    }
    return headers;
}

/**
 * Computa transiciones, periodos ON y espurios a partir de mediciones de rotativo.
 * Espurio: pulso ON con duración < 1 s (ruido/glitch del sensor, no operación real).
 */
function computeRotativoStats(samples: RotativoMeasurement[]): RotativoStats | null {
    if (samples.length === 0) return null;
    const sorted = [...samples].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    const transitions: Array<{ iso: string; from: string; to: string }> = [];
    const onPeriods: Array<{ startIso: string; endIso: string; durationSec: number }> = [];
    let lastState = sorted[0].state;
    let currentOnStart: Date | null = lastState === '1' ? sorted[0].timestamp : null;
    for (let i = 1; i < sorted.length; i++) {
        const s = sorted[i];
        if (s.state !== lastState) {
            transitions.push({ iso: s.timestamp.toISOString(), from: lastState, to: s.state });
            if (s.state === '1') {
                currentOnStart = s.timestamp;
            } else if (s.state === '0' && currentOnStart) {
                const durationSec = (s.timestamp.getTime() - currentOnStart.getTime()) / 1000;
                onPeriods.push({ startIso: currentOnStart.toISOString(), endIso: s.timestamp.toISOString(), durationSec });
                currentOnStart = null;
            }
            lastState = s.state;
        }
    }
    // Si terminó en ON, cierro con el último timestamp
    if (currentOnStart) {
        const last = sorted[sorted.length - 1].timestamp;
        const durationSec = (last.getTime() - currentOnStart.getTime()) / 1000;
        onPeriods.push({ startIso: currentOnStart.toISOString(), endIso: last.toISOString(), durationSec });
    }
    const onTotalSec = onPeriods.reduce((s, p) => s + p.durationSec, 0);
    const spuriousCount = onPeriods.filter(p => p.durationSec < 1).length;
    return {
        firstIso: sorted[0].timestamp.toISOString(),
        lastIso: sorted[sorted.length - 1].timestamp.toISOString(),
        samples: sorted.length,
        transitions,
        transitionsCount: transitions.length,
        onPeriods,
        onTotalSec,
        spuriousCount,
        finalState: lastState,
    };
}

/**
 * Detector de eventos in-memory con la MISMA lógica canónica del pipeline:
 *   • Inicia episodio cuando una muestra supera umbrales (SI/SIF/roll/pitch)
 *   • Cierra episodio solo cuando hay END_GAP_MS continuos de normalidad
 *     (no cada vez que hay 1 muestra normal — así NO se fragmenta una maniobra
 *     real de 3 s en 5 eventos falsos)
 *   • Tope duro MAX_EPISODE_MS para evitar runaway
 *   • Un episodio = UN evento con tipos acumulados (roll y pitch pueden
 *     aparecer en momentos distintos de la misma maniobra)
 *   • Peak = muestra de menor SI del episodio entero
 *
 * Referencia: backend/src/services/EventDetectorWithGPS.ts:720-724.
 */
function detectEventsFromMeasurements(samples: StabilityMeasurement[]): DetectedEvent[] {
    if (samples.length === 0) return [];
    const sorted = [...samples].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

    // Umbrales — idénticos a backend/src/config/thresholds.ts
    const LEVE_MAX = 0.50;
    const MODERADA_MAX = 0.35;
    const GRAVE_MAX = 0.20;
    const SIF_CRITICAL = 0.17;
    const ROLL_THRESHOLD_DEG = 15;
    const PITCH_THRESHOLD_DEG = 10;
    // Cierre del episodio: 700 ms continuos de normalidad (mismo valor que el canónico)
    const END_GAP_MS = 700;
    // Tope duro para evitar episodios infinitos en sesiones con ruido constante
    const MAX_EPISODE_MS = 30_000;
    const MIN_DURATION_MS = 150;

    const isAnomalous = (m: StabilityMeasurement): boolean => {
        return m.si < LEVE_MAX
            || (typeof m.sif === 'number' && m.sif < SIF_CRITICAL)
            || Math.abs(m.roll) > ROLL_THRESHOLD_DEG
            || Math.abs(m.pitch) > PITCH_THRESHOLD_DEG;
    };

    const classifySample = (m: StabilityMeasurement): string | null => {
        const absRoll = Math.abs(m.roll);
        const absPitch = Math.abs(m.pitch);
        const rollSign: 'DERECHA' | 'IZQUIERDA' = m.roll > 0 ? 'DERECHA' : 'IZQUIERDA';
        if (absRoll > absPitch && absRoll > ROLL_THRESHOLD_DEG) {
            return m.si < MODERADA_MAX ? `VUELCO_LATERAL_${rollSign}` : `CURVA_RAPIDA_${rollSign}`;
        }
        if (absPitch > PITCH_THRESHOLD_DEG) {
            if (m.pitch > 0) {
                const sifCritical = typeof m.sif === 'number' && m.sif < SIF_CRITICAL;
                return sifCritical ? 'VUELCO_FRONTAL' : 'FRENADA_SEVERA';
            }
            return 'ACELERACION_BRUSCA';
        }
        if (m.si < LEVE_MAX) return 'MANIOBRA_BRUSCA';
        return null;
    };

    const buildEvent = (group: StabilityMeasurement[]): DetectedEvent => {
        const peak = group.reduce((p, s) => (s.si < p.si ? s : p), group[0]);
        // Tipos acumulados de TODAS las muestras anómalas del episodio (únicos)
        const typeSet = new Set<string>();
        for (const s of group) {
            const t = classifySample(s);
            if (t) typeSet.add(t);
        }
        if (typeSet.size === 0) typeSet.add('MANIOBRA_BRUSCA');
        const severity: DetectedEvent['severity'] =
            peak.si < GRAVE_MAX ? 'GRAVE' :
            peak.si < MODERADA_MAX ? 'MODERADA' : 'LEVE';

        return {
            timestampIso: group[0].timestamp.toISOString(), // inicio del episodio
            types: Array.from(typeSet),
            severity,
            siPeak: Number(peak.si.toFixed(4)),
            sifPeak: typeof peak.sif === 'number' ? Number(peak.sif.toFixed(4)) : null,
            rollPeak: Number(peak.roll.toFixed(2)),
            pitchPeak: Number(peak.pitch.toFixed(2)),
            durationMs: group[group.length - 1].timestamp.getTime() - group[0].timestamp.getTime(),
            sampleCount: group.length,
        };
    };

    const events: DetectedEvent[] = [];
    let episode: StabilityMeasurement[] = [];
    let episodeStartMs = 0;
    let normalStreakStartMs: number | null = null;

    for (const m of sorted) {
        const ts = m.timestamp.getTime();
        const anomalous = isAnomalous(m);

        if (episode.length === 0) {
            if (anomalous) {
                episode.push(m);
                episodeStartMs = ts;
                normalStreakStartMs = null;
            }
            continue;
        }

        // Tope duro: si el episodio ya lleva 30 s, cerramos aunque siga anómalo
        if (ts - episodeStartMs > MAX_EPISODE_MS) {
            events.push(buildEvent(episode));
            episode = anomalous ? [m] : [];
            episodeStartMs = anomalous ? ts : 0;
            normalStreakStartMs = null;
            continue;
        }

        episode.push(m);

        if (anomalous) {
            normalStreakStartMs = null;
        } else {
            if (normalStreakStartMs === null) normalStreakStartMs = ts;
            // Tuvimos END_GAP_MS continuos de normalidad → cerrar episodio
            if (ts - normalStreakStartMs >= END_GAP_MS) {
                // Recortar las muestras normales del final (no pertenecen al evento)
                while (episode.length > 0 && !isAnomalous(episode[episode.length - 1])) {
                    episode.pop();
                }
                if (episode.length > 0) events.push(buildEvent(episode));
                episode = [];
                episodeStartMs = 0;
                normalStreakStartMs = null;
            }
        }
    }

    // Cerrar episodio abierto al final del stream
    if (episode.length > 0) {
        while (episode.length > 0 && !isAnomalous(episode[episode.length - 1])) {
            episode.pop();
        }
        if (episode.length > 0) events.push(buildEvent(episode));
    }

    return events.filter(e => e.durationMs >= MIN_DURATION_MS);
}

/**
 * Agrupa mediciones por sesión usando los headers como boundaries.
 * Una medición pertenece a la sesión N si su timestamp ∈ [header_N, header_N+1).
 */
function groupByHeaders<T extends { timestamp: Date }>(items: T[], headers: SessionHeader[]): Map<number, T[]> {
    const groups = new Map<number, T[]>();
    if (headers.length === 0) return groups;
    const sorted = [...headers].sort((a, b) => a.headerTs.getTime() - b.headerTs.getTime());
    for (const h of sorted) groups.set(h.sessionNum, []);
    for (const item of items) {
        const ms = item.timestamp.getTime();
        let targetSession = sorted[0].sessionNum;
        for (const h of sorted) {
            if (ms >= h.headerTs.getTime()) targetSession = h.sessionNum;
            else break;
        }
        groups.get(targetSession)?.push(item);
    }
    return groups;
}

function computeStabilityStats(samples: StabilityMeasurement[], marcadores: number): StabilityStats | null {
    if (samples.length === 0) return null;
    const sorted = [...samples].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    let gapMax = 0;
    let gapCumulative = 0;
    let inversions = 0;
    const dupSet = new Set<number>();
    const seen = new Set<number>();
    let siSum = 0;
    let siMin = Infinity;
    let siMax = -Infinity;
    for (let i = 0; i < sorted.length; i++) {
        const ms = sorted[i].timestamp.getTime();
        if (seen.has(ms)) dupSet.add(ms);
        seen.add(ms);
        siSum += sorted[i].si;
        if (sorted[i].si < siMin) siMin = sorted[i].si;
        if (sorted[i].si > siMax) siMax = sorted[i].si;
        if (i > 0) {
            const dt = (ms - sorted[i - 1].timestamp.getTime()) / 1000;
            if (dt < 0) inversions++;
            if (dt > 1) {
                gapCumulative += dt - 0.1;
                if (dt > gapMax) gapMax = dt;
            }
        }
    }
    const first = sorted[0].timestamp;
    const last = sorted[sorted.length - 1].timestamp;
    const durationSec = (last.getTime() - first.getTime()) / 1000;
    return {
        firstIso: first.toISOString(),
        lastIso: last.toISOString(),
        samples: sorted.length,
        durationSec,
        gapMaxSec: gapMax,
        gapCumulativeSec: gapCumulative,
        monotonicityInversions: inversions,
        duplicateTimestamps: dupSet.size,
        siMean: siSum / sorted.length,
        siMin: siMin === Infinity ? 0 : siMin,
        siMax: siMax === -Infinity ? 0 : siMax,
        marcadoresDetectados: marcadores,
    };
}

function computeGpsStats(points: GPSPoint[], allRawSamples: number, header: SessionHeader): GpsStats | null {
    if (allRawSamples === 0 && points.length === 0) return null;
    const sorted = [...points].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    const fixed = sorted.filter(p => Number.isFinite(p.latitude) && Number.isFinite(p.longitude) && (p.latitude !== 0 || p.longitude !== 0));
    const firstFix = fixed[0] ?? null;
    const ttfSec = firstFix ? Math.max(0, (firstFix.timestamp.getTime() - header.headerTs.getTime()) / 1000) : null;
    const coldStart = fixed.length === 0 || (ttfSec !== null && ttfSec > 5);
    const outages: Array<{ startIso: string; endIso: string; durationSec: number }> = [];
    if (fixed.length >= 2) {
        for (let i = 1; i < fixed.length; i++) {
            const dt = (fixed[i].timestamp.getTime() - fixed[i - 1].timestamp.getTime()) / 1000;
            if (dt > 3) {
                outages.push({
                    startIso: fixed[i - 1].timestamp.toISOString(),
                    endIso: fixed[i].timestamp.toISOString(),
                    durationSec: dt,
                });
            }
        }
    }
    const firstIso = sorted[0]?.timestamp.toISOString() ?? header.headerTs.toISOString();
    const lastIso = sorted[sorted.length - 1]?.timestamp.toISOString() ?? firstIso;
    const maxSpeed = fixed.reduce((m, p) => (p.speed > m ? p.speed : m), 0);
    const cep50 = computeCep50(fixed);
    // Denominador = samples raw totales (incluye líneas sin fix); evita 0/0 → NaN → null vía JSON
    const denom = Math.max(sorted.length, allRawSamples);
    const fixRatioPct = denom > 0 ? (fixed.length / denom) * 100 : 0;
    return {
        firstIso,
        lastIso,
        samples: Math.max(sorted.length, allRawSamples),
        fixedSamples: fixed.length,
        fixRatioPct,
        firstFixIso: firstFix?.timestamp.toISOString() ?? null,
        ttfSec,
        coldStart,
        outages,
        cep50m: cep50,
        maxSpeedKmh: maxSpeed > 0 ? maxSpeed : null,
    };
}

/**
 * CEP50 = mediana de la distancia al centroide. Aproximación rápida en metros
 * asumiendo escala plana local (válido para trayectos < 10 km).
 */
function computeCep50(points: GPSPoint[]): number | null {
    if (points.length < 5) return null;
    const latMean = points.reduce((s, p) => s + p.latitude, 0) / points.length;
    const lonMean = points.reduce((s, p) => s + p.longitude, 0) / points.length;
    const kmPerDegLat = 111.32;
    const kmPerDegLon = 111.32 * Math.cos((latMean * Math.PI) / 180);
    const dists = points.map(p => {
        const dx = (p.longitude - lonMean) * kmPerDegLon * 1000;
        const dy = (p.latitude - latMean) * kmPerDegLat * 1000;
        return Math.sqrt(dx * dx + dy * dy);
    }).sort((a, b) => a - b);
    const mid = Math.floor(dists.length / 2);
    return dists.length % 2 === 0 ? (dists[mid - 1] + dists[mid]) / 2 : dists[mid];
}

function buildAutoChecks(stab: StabilityStats | null, gps: GpsStats | null, header: SessionHeader): AutoCheck[] {
    const checks: AutoCheck[] = [];
    // ③ Coherencia trip markers (header vs primer muestra de estabilidad)
    if (stab) {
        const driftSec = Math.abs((new Date(stab.firstIso).getTime() - header.headerTs.getTime()) / 1000);
        checks.push({
            id: 'coherence_markers',
            label: 'Coherencia primer ts estabilidad vs cabecera',
            threshold: `≤ ${THRESHOLDS.coherenceTripMarkersSec} s`,
            value: Number(driftSec.toFixed(2)),
            passed: driftSec <= THRESHOLDS.coherenceTripMarkersSec ? 'pass' : 'fail',
            section: '③ Tiempos',
        });
        checks.push({
            id: 'monotonicity',
            label: 'Monotonicidad de timestamps',
            threshold: '0 inv.',
            value: stab.monotonicityInversions,
            passed: stab.monotonicityInversions === 0 ? 'pass' : 'fail',
            section: '⑨ Cotejo',
        });
        checks.push({
            id: 'gap_max',
            label: 'Gap máximo individual',
            threshold: `≤ ${THRESHOLDS.gapMaxSec} s`,
            value: Number(stab.gapMaxSec.toFixed(2)),
            passed: stab.gapMaxSec <= THRESHOLDS.gapMaxSec ? 'pass' : 'fail',
            section: '⑨ Cotejo',
        });
        const gapPct = stab.durationSec > 0 ? (stab.gapCumulativeSec / stab.durationSec) * 100 : 0;
        checks.push({
            id: 'gap_cumulative',
            label: 'Gap acumulado vs duración',
            threshold: `≤ ${THRESHOLDS.gapCumulativePct} %`,
            value: `${gapPct.toFixed(2)} %`,
            passed: gapPct <= THRESHOLDS.gapCumulativePct ? 'pass' : 'fail',
            section: '⑨ Cotejo',
        });
        checks.push({
            id: 'duplicates',
            label: 'Timestamps duplicados',
            threshold: '0',
            value: stab.duplicateTimestamps,
            passed: stab.duplicateTimestamps === 0 ? 'pass' : 'fail',
            section: '⑨ Cotejo',
        });
    }
    // ⑥ GNSS
    if (gps) {
        checks.push({
            id: 'gnss_fix_ratio',
            label: 'Ratio de puntos con fix GNSS',
            threshold: 'informativo',
            value: `${gps.fixRatioPct.toFixed(1)} %`,
            passed: gps.fixRatioPct >= 50 ? 'pass' : gps.fixRatioPct === 0 ? 'fail' : 'manual',
            section: '⑥ GNSS',
        });
        checks.push({
            id: 'gnss_ttff',
            label: 'Time to first fix (TTFF)',
            threshold: 'informativo',
            value: gps.ttfSec === null ? 'sin fix' : `${gps.ttfSec.toFixed(1)} s`,
            passed: gps.firstFixIso ? 'pass' : 'fail',
            section: '⑦ Especiales',
        });
        checks.push({
            id: 'gnss_cold_start',
            label: 'Arranque en frío detectado',
            threshold: 'detecc.',
            value: gps.coldStart ? 'sí' : 'no',
            passed: gps.coldStart ? 'manual' : 'pass',
            section: '⑦ Especiales',
        });
        checks.push({
            id: 'gnss_outages',
            label: 'Incidencias GNSS (> 3 s sin fix)',
            threshold: 'informativo',
            value: gps.outages.length,
            passed: 'manual',
            section: '⑥ GNSS',
        });
        if (gps.cep50m !== null) {
            checks.push({
                id: 'gps_cep50',
                label: 'GPS CEP50',
                threshold: `≤ ${THRESHOLDS.gpsCep50m} m`,
                value: `${gps.cep50m.toFixed(2)} m`,
                passed: gps.cep50m <= THRESHOLDS.gpsCep50m ? 'pass' : 'fail',
                section: '⑨ Cotejo',
            });
        } else {
            checks.push({
                id: 'gps_cep50',
                label: 'GPS CEP50',
                threshold: `≤ ${THRESHOLDS.gpsCep50m} m`,
                value: null,
                passed: 'na',
                section: '⑨ Cotejo',
            });
        }
    }
    // ⑤ Rotativos — sin archivo => N/A (se setea desde afuera)
    return checks;
}

interface FileInput {
    buffer: Buffer;
    name: string;
    size: number;
}

interface AnalysisInput {
    estabilidad?: FileInput;
    gps?: FileInput;
    rotativo?: FileInput;
    can?: FileInput;
}

interface AnalysisPayload {
    success: true;
    files: Record<'estabilidad' | 'gps' | 'rotativo' | 'can', { name: string; bytes: number } | null>;
    sessions: SessionReport[];
    thresholds: typeof THRESHOLDS;
    planRef: 'TP-DBHM-2026-001';
}

/**
 * Core reutilizable: parsea buffers, sesiona, corre checks + detector, devuelve
 * el payload completo. Usado por /analyze (preview) y /save y /reanalyze (persist).
 */
function performAnalysis(input: AnalysisInput): AnalysisPayload {
    const { estabilidad: stabFile, gps: gpsFile, rotativo: rotFile, can: canFile } = input;

    const stabHeaders = stabFile ? extractSessionHeaders(stabFile.buffer, 'ESTABILIDAD') : [];
    const gpsHeaders = gpsFile ? extractSessionHeaders(gpsFile.buffer, 'GPS') : [];
    const rotHeaders = rotFile ? extractSessionHeaders(rotFile.buffer, 'ROTATIVO') : [];

        // Unificar sesiones: la unión de sessionNum de los tres archivos
        const allSessionNums = new Set<number>();
        stabHeaders.forEach(h => allSessionNums.add(h.sessionNum));
        gpsHeaders.forEach(h => allSessionNums.add(h.sessionNum));
        rotHeaders.forEach(h => allSessionNums.add(h.sessionNum));
        const sessionNums = Array.from(allSessionNums).sort((a, b) => a - b);

        const stabResult = stabFile ? parseEstabilidadRobust(stabFile.buffer) : null;
        const gpsResult = gpsFile ? parseGPSRobust(gpsFile.buffer) : null;
        const rotResult = rotFile ? parseRotativoRobust(rotFile.buffer) : null;

        const stabByHeader = stabResult && stabHeaders.length > 0
            ? groupByHeaders(stabResult.mediciones, stabHeaders)
            : new Map<number, StabilityMeasurement[]>();
        const gpsByHeader = gpsResult && gpsHeaders.length > 0
            ? groupByHeaders(gpsResult.puntos, gpsHeaders)
            : new Map<number, GPSPoint[]>();
        const rotByHeader = rotResult && rotHeaders.length > 0
            ? groupByHeaders(rotResult.mediciones, rotHeaders)
            : new Map<number, RotativoMeasurement[]>();

        // Contar líneas raw de GPS por sesión para saber cuántas había originalmente
        const gpsRawLinesBySession = gpsFile ? countGpsRawLinesBySession(gpsFile.buffer, gpsHeaders) : new Map<number, number>();

        const sessionReports: SessionReport[] = sessionNums.map(sessionNum => {
            const stabHeader = stabHeaders.find(h => h.sessionNum === sessionNum);
            const gpsHeader = gpsHeaders.find(h => h.sessionNum === sessionNum);
            const rotHeader = rotHeaders.find(h => h.sessionNum === sessionNum);
            const header = stabHeader ?? gpsHeader ?? rotHeader!;
            const stabSamples = stabByHeader.get(sessionNum) ?? [];
            const gpsSamples = gpsByHeader.get(sessionNum) ?? [];
            const rotSamples = rotByHeader.get(sessionNum) ?? [];
            const rawGpsLineCount = gpsRawLinesBySession.get(sessionNum) ?? gpsSamples.length;

            const stab = computeStabilityStats(stabSamples, 0);
            const gps = gpsHeader ? computeGpsStats(gpsSamples, rawGpsLineCount, gpsHeader) : null;
            const rotativo = rotHeader ? computeRotativoStats(rotSamples) : null;
            const detectedEvents = detectEventsFromMeasurements(stabSamples);
            const checks = buildAutoChecks(stab, gps, header);

            // ④ Eventos provocados — se reporta lo detectado por el Hums
            checks.push({
                id: 'events_detected',
                label: 'Eventos detectados por el Hums',
                threshold: 'informativo',
                value: detectedEvents.length,
                passed: 'manual',
                section: '④ Eventos',
            });

            // Rotativos: si hay archivo, calculamos; si no, N/A
            if (rotativo) {
                checks.push({
                    id: 'rotativos_transitions',
                    label: 'Rotativos: transiciones ON/OFF detectadas',
                    threshold: 'informativo',
                    value: rotativo.transitionsCount,
                    passed: rotativo.transitionsCount > 0 ? 'pass' : 'manual',
                    section: '⑤ Rotativos',
                });
                checks.push({
                    id: 'rotativos_spurious',
                    label: 'Rotativos: eventos espurios (pulsos ON < 1 s)',
                    threshold: '0',
                    value: rotativo.spuriousCount,
                    passed: rotativo.spuriousCount === 0 ? 'pass' : 'fail',
                    section: '⑨ Cotejo',
                });
                checks.push({
                    id: 'rotativos_active',
                    label: 'Rotativos: tiempo total en ON',
                    threshold: 'informativo',
                    value: `${rotativo.onTotalSec.toFixed(1)} s`,
                    passed: 'manual',
                    section: '⑤ Rotativos',
                });
            } else if (!rotFile) {
                checks.push({
                    id: 'rotativos',
                    label: 'Archivo ROTATIVO presente',
                    threshold: '—',
                    value: 'N/A (vehículo sin rotativo)',
                    passed: 'na',
                    section: '⑤ Rotativos',
                });
            } else {
                checks.push({
                    id: 'rotativos',
                    label: 'Archivo ROTATIVO presente pero sin datos para esta sesión',
                    threshold: '—',
                    value: 'sin muestras',
                    passed: 'manual',
                    section: '⑤ Rotativos',
                });
            }
            if (!canFile) {
                checks.push({
                    id: 'can',
                    label: 'Archivo CAN presente',
                    threshold: '—',
                    value: 'N/A',
                    passed: 'na',
                    section: '⑨ Cotejo',
                });
            }

            return {
                sessionNum,
                headerIso: header.headerTs.toISOString(),
                stability: stab,
                gps,
                rotativo,
                detectedEvents,
                autoChecks: checks,
                artifacts: {
                    coldStart: gps?.coldStart ?? false,
                    reset: false,
                    crossMidnight: stab ? (new Date(stab.firstIso).getDate() !== new Date(stab.lastIso).getDate()) : false,
                    dstChange: false,
                },
            };
        });

    return {
        success: true,
        files: {
            estabilidad: stabFile ? { name: stabFile.name, bytes: stabFile.size } : null,
            gps: gpsFile ? { name: gpsFile.name, bytes: gpsFile.size } : null,
            rotativo: rotFile ? { name: rotFile.name, bytes: rotFile.size } : null,
            can: canFile ? { name: canFile.name, bytes: canFile.size } : null,
        },
        sessions: sessionReports,
        thresholds: THRESHOLDS,
        planRef: 'TP-DBHM-2026-001',
    };
}

/** Convierte el Multer file a FileInput (unifica con la variante leída de disco). */
function toFileInput(f: Express.Multer.File | undefined): FileInput | undefined {
    return f ? { buffer: f.buffer, name: f.originalname, size: f.size } : undefined;
}

/** Lee un archivo de disco como FileInput. Devuelve undefined si no existe. */
async function readFileInput(dir: string, filename: string): Promise<FileInput | undefined> {
    try {
        const filePath = path.join(dir, filename);
        const buffer = await fs.readFile(filePath);
        const stat = await fs.stat(filePath);
        return { buffer, name: filename, size: stat.size };
    } catch {
        return undefined;
    }
}

const bodySchema = z.object({
    sessionNum: z.coerce.number().int().optional(),
});

router.post('/analyze', uploadFields, async (req, res) => {
    try {
        const files = req.files as Record<string, Express.Multer.File[]> | undefined;
        const stabFile = files?.estabilidad?.[0];
        const gpsFile = files?.gps?.[0];

        if (!stabFile && !gpsFile) {
            return res.status(400).json({ success: false, error: 'Se requiere al menos un archivo GPS o ESTABILIDAD' });
        }
        const parsed = bodySchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ success: false, error: parsed.error.errors[0]?.message ?? 'Parámetros inválidos' });
        }

        const payload = performAnalysis({
            estabilidad: toFileInput(stabFile),
            gps: toFileInput(gpsFile),
            rotativo: toFileInput(files?.rotativo?.[0]),
            can: toFileInput(files?.can?.[0]),
        });
        return res.json(payload);
    } catch (error) {
        logger.error('[adminForensicsManual] analyze error', error);
        return res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Error interno' });
    }
});

/**
 * Cuenta líneas de datos GPS por sesión (incluye líneas sin fix, útiles para
 * saber cuántos "samples" hubo aunque no tuvieran coordenadas).
 */
function countGpsRawLinesBySession(buffer: Buffer, headers: SessionHeader[]): Map<number, number> {
    const result = new Map<number, number>();
    if (headers.length === 0) return result;
    const content = buffer.toString('utf-8').replace(/\0/g, '');
    const lines = content.split('\n');
    const sorted = [...headers].sort((a, b) => a.sourceOffset - b.sourceOffset);
    for (let i = 0; i < sorted.length; i++) {
        const start = sorted[i].sourceOffset;
        const end = i < sorted.length - 1 ? sorted[i + 1].sourceOffset : lines.length;
        let count = 0;
        for (let j = start + 2; j < end; j++) {
            const line = lines[j]?.trim();
            if (line && !line.startsWith('GPS;') && !line.startsWith('Timestamp')) count++;
        }
        result.set(sorted[i].sessionNum, count);
    }
    return result;
}

// ────────────────────────────────────────────────────────────────────────────
// Persistencia: ForensicTest (prueba guardada en BD + raw en disco)
// ────────────────────────────────────────────────────────────────────────────

const FILE_NAMES: Record<'estabilidad' | 'gps' | 'rotativo' | 'can', string> = {
    estabilidad: 'estabilidad.txt',
    gps: 'gps.txt',
    rotativo: 'rotativo.txt',
    can: 'can.txt',
};

function forensicTestDir(testId: string): string {
    return path.join(getDatosDobackPath(), FORENSIC_TESTS_SUBDIR, testId);
}

/** Escribe los FileInput presentes en el directorio del test. */
async function writeRawFiles(dir: string, input: AnalysisInput): Promise<void> {
    await fs.mkdir(dir, { recursive: true });
    const entries: Array<[keyof AnalysisInput, FileInput | undefined]> = [
        ['estabilidad', input.estabilidad],
        ['gps', input.gps],
        ['rotativo', input.rotativo],
        ['can', input.can],
    ];
    for (const [key, f] of entries) {
        if (f) await fs.writeFile(path.join(dir, FILE_NAMES[key]), f.buffer);
    }
}

/** Lee los raw files del disco en formato AnalysisInput para re-analizar. */
async function readRawFilesFromDir(dir: string): Promise<AnalysisInput> {
    return {
        estabilidad: await readFileInput(dir, FILE_NAMES.estabilidad),
        gps: await readFileInput(dir, FILE_NAMES.gps),
        rotativo: await readFileInput(dir, FILE_NAMES.rotativo),
        can: await readFileInput(dir, FILE_NAMES.can),
    };
}

const saveBodySchema = z.object({
    vehicleId: z.string().uuid().optional(),
    tripId: z.string().max(64).optional(),
    tcCase: z.string().max(64).optional(),
    plate: z.string().max(32).optional(),
    fwDoback: z.string().max(32).optional(),
    fwHums: z.string().max(32).optional(),
    engineer: z.string().max(128).optional(),
    driver: z.string().max(128).optional(),
    plannedRoute: z.string().max(512).optional(),
    weather: z.string().max(256).optional(),
    observations: z.string().max(4000).optional(),
});

/**
 * POST /save — crea una ForensicTest, persiste raw en disco y el análisis en BD.
 */
router.post('/save', uploadFields, async (req, res) => {
    try {
        const orgId = req.orgId;
        const userId = req.user?.id;
        if (!orgId) return res.status(400).json({ success: false, error: 'orgId requerido' });

        const files = req.files as Record<string, Express.Multer.File[]> | undefined;
        const stabFile = files?.estabilidad?.[0];
        const gpsFile = files?.gps?.[0];
        if (!stabFile && !gpsFile) {
            return res.status(400).json({ success: false, error: 'Se requiere al menos GPS o ESTABILIDAD' });
        }

        const parsed = saveBodySchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ success: false, error: parsed.error.errors[0]?.message ?? 'Parámetros inválidos' });
        }
        const meta = parsed.data;

        const input: AnalysisInput = {
            estabilidad: toFileInput(stabFile),
            gps: toFileInput(gpsFile),
            rotativo: toFileInput(files?.rotativo?.[0]),
            can: toFileInput(files?.can?.[0]),
        };
        const payload = performAnalysis(input);

        // Extraer deviceIdentifier y testDate del primer header disponible
        const firstSession = payload.sessions[0];
        if (!firstSession) {
            return res.status(400).json({ success: false, error: 'No se detectaron sesiones en los archivos' });
        }
        const testDate = new Date(firstSession.headerIso);
        const deviceIdentifier = extractDeviceFromBuffer(input) ?? 'UNKNOWN';

        const created = await prisma.forensicTest.create({
            data: {
                organizationId: orgId,
                createdByUserId: userId ?? null,
                vehicleId: meta.vehicleId ?? null,
                deviceIdentifier,
                testDate,
                tripId: meta.tripId ?? null,
                tcCase: meta.tcCase ?? null,
                plate: meta.plate ?? null,
                fwDoback: meta.fwDoback ?? null,
                fwHums: meta.fwHums ?? null,
                engineer: meta.engineer ?? null,
                driver: meta.driver ?? null,
                plannedRoute: meta.plannedRoute ?? null,
                weather: meta.weather ?? null,
                observations: meta.observations ?? null,
                rawFilesDir: '', // lo actualizo con el ID real
                analysisResultJson: payload as object,
                // groundTruthJson y verdict se dejan sin definir (Prisma guarda NULL en DB)
            },
        });

        const dir = forensicTestDir(created.id);
        await writeRawFiles(dir, input);
        const relDir = path.join(FORENSIC_TESTS_SUBDIR, created.id);
        const updated = await prisma.forensicTest.update({
            where: { id: created.id },
            data: { rawFilesDir: relDir },
        });

        return res.json({ success: true, test: updated, analysis: payload });
    } catch (error) {
        logger.error('[adminForensicsManual] save error', error);
        return res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Error interno' });
    }
});

/** Extrae el identificador de dispositivo de la primera cabecera de cualquier buffer. */
function extractDeviceFromBuffer(input: AnalysisInput): string | null {
    const buffers = [input.estabilidad, input.gps, input.rotativo];
    for (const f of buffers) {
        if (!f) continue;
        const content = f.buffer.toString('utf-8').replace(/\0/g, '').slice(0, 500);
        const m = content.match(/;([A-Z]+\d+);Sesi[óo]n:/);
        if (m) return m[1];
    }
    return null;
}

/** GET /tests — listado filtrable por org actual. */
const listQuerySchema = z.object({
    vehicleId: z.string().uuid().optional(),
    deviceIdentifier: z.string().optional(),
    dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
});

router.get('/tests', async (req, res) => {
    try {
        const orgId = req.orgId;
        if (!orgId) return res.status(400).json({ success: false, error: 'orgId requerido' });
        const parsed = listQuerySchema.safeParse(req.query);
        if (!parsed.success) {
            return res.status(400).json({ success: false, error: parsed.error.errors[0]?.message ?? 'Parámetros inválidos' });
        }
        const { vehicleId, deviceIdentifier, dateFrom, dateTo, limit } = parsed.data;

        const where: Record<string, unknown> = { organizationId: orgId };
        if (vehicleId) where.vehicleId = vehicleId;
        if (deviceIdentifier) where.deviceIdentifier = deviceIdentifier;
        if (dateFrom || dateTo) {
            where.testDate = {
                ...(dateFrom ? { gte: new Date(`${dateFrom}T00:00:00Z`) } : {}),
                ...(dateTo ? { lte: new Date(`${dateTo}T23:59:59Z`) } : {}),
            };
        }

        const tests = await prisma.forensicTest.findMany({
            where,
            orderBy: { testDate: 'desc' },
            take: limit,
            select: {
                id: true, deviceIdentifier: true, testDate: true, vehicleId: true,
                tripId: true, tcCase: true, plate: true, engineer: true, driver: true,
                verdict: true, createdAt: true, updatedAt: true,
            },
        });

        // Contar sesiones por test (del analysisResultJson, no es crítico ser exacto)
        const testsWithSessionCount = await Promise.all(tests.map(async (t) => {
            const full = await prisma.forensicTest.findUnique({
                where: { id: t.id },
                select: { analysisResultJson: true },
            });
            const result = full?.analysisResultJson as { sessions?: unknown[] } | null;
            const sessionCount = Array.isArray(result?.sessions) ? result!.sessions!.length : 0;
            return { ...t, sessionCount };
        }));

        return res.json({ success: true, tests: testsWithSessionCount });
    } catch (error) {
        logger.error('[adminForensicsManual] list tests error', error);
        return res.status(500).json({ success: false, error: 'Error interno' });
    }
});

/** GET /tests/:id — detalle completo para reabrir el checklist. */
router.get('/tests/:id', async (req, res) => {
    try {
        const orgId = req.orgId;
        if (!orgId) return res.status(400).json({ success: false, error: 'orgId requerido' });
        const { id } = req.params;
        const test = await prisma.forensicTest.findFirst({
            where: { id, organizationId: orgId },
        });
        if (!test) return res.status(404).json({ success: false, error: 'No encontrada' });
        return res.json({ success: true, test });
    } catch (error) {
        logger.error('[adminForensicsManual] get test error', error);
        return res.status(500).json({ success: false, error: 'Error interno' });
    }
});

/** PATCH /tests/:id/ground-truth — guarda el cuaderno rellenado. */
const gtBodySchema = z.object({
    groundTruthJson: z.unknown(),
    verdict: z.enum(['PASS', 'FAIL', 'PARCIAL']).optional(),
    observations: z.string().max(4000).optional(),
});

router.patch('/tests/:id/ground-truth', async (req, res) => {
    try {
        const orgId = req.orgId;
        if (!orgId) return res.status(400).json({ success: false, error: 'orgId requerido' });
        const { id } = req.params;
        const parsed = gtBodySchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ success: false, error: parsed.error.errors[0]?.message ?? 'Parámetros inválidos' });
        }
        const existing = await prisma.forensicTest.findFirst({ where: { id, organizationId: orgId } });
        if (!existing) return res.status(404).json({ success: false, error: 'No encontrada' });

        const updated = await prisma.forensicTest.update({
            where: { id },
            data: {
                groundTruthJson: parsed.data.groundTruthJson as object,
                ...(parsed.data.verdict !== undefined ? { verdict: parsed.data.verdict } : {}),
                ...(parsed.data.observations !== undefined ? { observations: parsed.data.observations } : {}),
            },
        });
        return res.json({ success: true, test: updated });
    } catch (error) {
        logger.error('[adminForensicsManual] patch GT error', error);
        return res.status(500).json({ success: false, error: 'Error interno' });
    }
});

/** POST /tests/:id/reanalyze — re-corre el detector sobre los raw persistidos. */
router.post('/tests/:id/reanalyze', async (req, res) => {
    try {
        const orgId = req.orgId;
        if (!orgId) return res.status(400).json({ success: false, error: 'orgId requerido' });
        const { id } = req.params;
        const test = await prisma.forensicTest.findFirst({ where: { id, organizationId: orgId } });
        if (!test) return res.status(404).json({ success: false, error: 'No encontrada' });

        const absDir = path.resolve(getDatosDobackPath(), test.rawFilesDir);
        const input = await readRawFilesFromDir(absDir);
        if (!input.estabilidad && !input.gps) {
            return res.status(500).json({ success: false, error: 'Archivos raw no encontrados en disco' });
        }
        const payload = performAnalysis(input);
        const updated = await prisma.forensicTest.update({
            where: { id },
            data: { analysisResultJson: payload as object },
        });
        return res.json({ success: true, test: updated, analysis: payload });
    } catch (error) {
        logger.error('[adminForensicsManual] reanalyze error', error);
        return res.status(500).json({ success: false, error: 'Error interno' });
    }
});

/** DELETE /tests/:id — borra la prueba y sus archivos en disco. */
router.delete('/tests/:id', async (req, res) => {
    try {
        const orgId = req.orgId;
        if (!orgId) return res.status(400).json({ success: false, error: 'orgId requerido' });
        const { id } = req.params;
        const existing = await prisma.forensicTest.findFirst({ where: { id, organizationId: orgId } });
        if (!existing) return res.status(404).json({ success: false, error: 'No encontrada' });

        await prisma.forensicTest.delete({ where: { id } });
        const absDir = path.resolve(getDatosDobackPath(), existing.rawFilesDir);
        await fs.rm(absDir, { recursive: true, force: true });
        return res.json({ success: true });
    } catch (error) {
        logger.error('[adminForensicsManual] delete error', error);
        return res.status(500).json({ success: false, error: 'Error interno' });
    }
});

export default router;
