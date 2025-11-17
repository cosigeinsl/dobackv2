import fs from 'fs';
import path from 'path';
import { createLogger } from '../../backend/dist/src/utils/logger.js';

interface SessionRecord {
    timestamp: Date;
    state: number;
    lineNumber: number;
}

interface SessionBlock {
    sessionId: number;
    filePath: string;
    headerTimestamp: Date | null;
    records: SessionRecord[];
}

interface SessionSummary {
    sessionId: number;
    fileName: string;
    headerTimestamp: Date | null;
    firstTimestamp: Date | null;
    lastTimestamp: Date | null;
    sampleCount: number;
    totalDurationMs: number;
    averageGapMs: number | null;
    maxGapMs: number | null;
    states: Map<number, number>;
    issues: string[];
}

interface SessionAggregate {
    sessionId: number;
    files: Set<string>;
    totalSamples: number;
    firstTimestamp: Date | null;
    lastTimestamp: Date | null;
    states: Map<number, number>;
    issues: Map<string, number>;
    maxGapMs: number;
    blocks: number;
}

const logger = createLogger('RotativoSummary');

const CMADRID_ROOT = path.join('backend', 'data', 'datosDoback', 'CMadrid');
const GAP_WARN_MS = 5 * 60 * 1000;
const HOLD_EXPECTATION_MS = 15 * 1000;
const OUTPUT_DIR = path.join('temp', 'analisis', 'rotativo-resumen');

function parseDateTime(value: string): Date | null {
    const [datePart, timePart] = value.split('-');
    if (!datePart || !timePart) {
        return null;
    }
    const [day, month, year] = datePart.split('/').map((token) => Number.parseInt(token, 10));
    const [hours, minutes, seconds] = timePart.split(':').map((token) => Number.parseInt(token, 10));
    if (
        Number.isNaN(day) ||
        Number.isNaN(month) ||
        Number.isNaN(year) ||
        Number.isNaN(hours) ||
        Number.isNaN(minutes) ||
        Number.isNaN(seconds)
    ) {
        return null;
    }
    return new Date(year, month - 1, day, hours, minutes, seconds);
}

function flushBlock(blocks: SessionBlock[], current: SessionBlock | null): SessionBlock | null {
    if (current) {
        blocks.push({
            sessionId: current.sessionId,
            filePath: current.filePath,
            headerTimestamp: current.headerTimestamp,
            records: [...current.records]
        });
    }
    return null;
}

function parseRotativoFile(filePath: string): SessionBlock[] {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split(/\r?\n/);
    const blocks: SessionBlock[] = [];
    let current: SessionBlock | null = null;
    let awaitingHeader = false;

    for (let index = 0; index < lines.length; index += 1) {
        const raw = lines[index];
        const line = raw.trim();
        if (line.length === 0) {
            continue;
        }

        if (line.startsWith('ROTATIVO;')) {
            current = flushBlock(blocks, current);
            const headerParts = line.split(';');
            const timestampRaw = headerParts.length > 1 ? headerParts[1] : '';
            const sessionMatch = line.match(/Sesión:(\d+)/i);
            const sessionId = sessionMatch ? Number.parseInt(sessionMatch[1], 10) : -1;
            const headerTimestamp = parseDateTime(timestampRaw);
            current = {
                sessionId,
                filePath,
                headerTimestamp,
                records: []
            };
            awaitingHeader = true;
            continue;
        }

        if (awaitingHeader) {
            if (line.toLowerCase().startsWith('fecha-hora')) {
                awaitingHeader = false;
            }
            continue;
        }

        if (!current) {
            // Datos fuera de un bloque identificado.
            continue;
        }

        const parts = line.split(';');
        if (parts.length < 2) {
            continue;
        }
        const timestamp = parseDateTime(parts[0]);
        const state = Number.parseInt(parts[1], 10);
        if (!timestamp || Number.isNaN(state)) {
            continue;
        }
        current.records.push({
            timestamp,
            state,
            lineNumber: index + 1
        });
    }

    flushBlock(blocks, current);
    return blocks;
}

function summarizeBlock(block: SessionBlock): SessionSummary {
    const sortedRecords = [...block.records].sort(
        (a, b) => a.timestamp.getTime() - b.timestamp.getTime()
    );
    const issues: string[] = [];
    const states = new Map<number, number>();

    if (sortedRecords.length === 0) {
        issues.push('sin lecturas en esta sesión dentro del archivo');
        return {
            sessionId: block.sessionId,
            fileName: path.basename(block.filePath),
            headerTimestamp: block.headerTimestamp,
            firstTimestamp: null,
            lastTimestamp: null,
            sampleCount: 0,
            totalDurationMs: 0,
            averageGapMs: null,
            maxGapMs: null,
            states,
            issues
        };
    }

    let totalGap = 0;
    let maxGap = 0;

    for (let index = 0; index < sortedRecords.length; index += 1) {
        const record = sortedRecords[index];
        states.set(record.state, (states.get(record.state) ?? 0) + 1);
        if (index === 0) {
            continue;
        }
        const prev = sortedRecords[index - 1];
        const gap = record.timestamp.getTime() - prev.timestamp.getTime();
        totalGap += gap;
        if (gap > maxGap) {
            maxGap = gap;
        }
    }

    if (sortedRecords.length === 1) {
        issues.push('solo hay una muestra; no se puede inferir continuidad');
    }

    if (maxGap > GAP_WARN_MS) {
        issues.push(
            `existen huecos de ${formatDuration(maxGap / 1000)} entre lecturas (esperado <= ${Math.round(
                GAP_WARN_MS / 1000
            )} s)`
        );
    } else if (maxGap > HOLD_EXPECTATION_MS && sortedRecords.length > 1) {
        issues.push(
            `la mayor separación entre lecturas es ${formatDuration(maxGap / 1000)} (supera el muestreo esperado de 15 s)`
        );
    }

    if (states.size === 1) {
        const [[uniqueState]] = [...states.entries()];
        if (uniqueState === 0) {
            issues.push('solo se registró estado 0 (rotativo apagado) en todo el bloque');
        }
    } else if (states.size === 0) {
        issues.push('no se identificaron estados válidos (posible formato incorrecto)');
    }

    const firstTimestamp = sortedRecords[0].timestamp;
    const lastTimestamp = sortedRecords[sortedRecords.length - 1].timestamp;
    const totalDurationMs = lastTimestamp.getTime() - firstTimestamp.getTime();
    const averageGapMs =
        sortedRecords.length > 1 ? totalGap / (sortedRecords.length - 1) : null;

    if (
        block.headerTimestamp &&
        firstTimestamp.getTime() - block.headerTimestamp.getTime() > GAP_WARN_MS
    ) {
        issues.push(
            `la primera lectura llega ${formatDuration(
                (firstTimestamp.getTime() - block.headerTimestamp.getTime()) / 1000
            )} después del encabezado`
        );
    }

    return {
        sessionId: block.sessionId,
        fileName: path.basename(block.filePath),
        headerTimestamp: block.headerTimestamp,
        firstTimestamp,
        lastTimestamp,
        sampleCount: sortedRecords.length,
        totalDurationMs,
        averageGapMs,
        maxGapMs: sortedRecords.length > 1 ? maxGap : null,
        states,
        issues
    };
}

function mergeSummaries(aggregate: Map<number, SessionAggregate>, summary: SessionSummary): void {
    const existing = aggregate.get(summary.sessionId);
    if (!existing) {
        aggregate.set(summary.sessionId, {
            sessionId: summary.sessionId,
            files: new Set([summary.fileName]),
            totalSamples: summary.sampleCount,
            firstTimestamp: summary.firstTimestamp,
            lastTimestamp: summary.lastTimestamp,
            states: new Map(summary.states),
            issues: new Map(summary.issues.map((issue) => [issue, 1])),
            maxGapMs: summary.maxGapMs ?? 0,
            blocks: 1
        });
        return;
    }

    existing.files.add(summary.fileName);
    existing.totalSamples += summary.sampleCount;
    existing.blocks += 1;
    if (
        summary.firstTimestamp &&
        (!existing.firstTimestamp ||
            summary.firstTimestamp.getTime() < existing.firstTimestamp.getTime())
    ) {
        existing.firstTimestamp = summary.firstTimestamp;
    }
    if (
        summary.lastTimestamp &&
        (!existing.lastTimestamp ||
            summary.lastTimestamp.getTime() > existing.lastTimestamp.getTime())
    ) {
        existing.lastTimestamp = summary.lastTimestamp;
    }

    for (const [state, count] of summary.states.entries()) {
        existing.states.set(state, (existing.states.get(state) ?? 0) + count);
    }
    for (const issue of summary.issues) {
        existing.issues.set(issue, (existing.issues.get(issue) ?? 0) + 1);
    }
    if ((summary.maxGapMs ?? 0) > existing.maxGapMs) {
        existing.maxGapMs = summary.maxGapMs ?? existing.maxGapMs;
    }
}

function formatDuration(totalSeconds: number | null): string {
    if (totalSeconds === null) {
        return 'N/A';
    }
    const seconds = Math.max(0, Math.round(totalSeconds));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;
    return `${hours.toString().padStart(2, '0')}:${minutes
        .toString()
        .padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
}

function ensureDir(dir: string): void {
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
}

function summarizeVehicleRotativo(vehicleId: string): { fileSummaries: unknown[]; sessionSummaries: unknown[] } {
    const vehicleRoot = path.join(CMADRID_ROOT, vehicleId);
    const rotativoDir = path.join(vehicleRoot, 'ROTATIVO');

    if (!fs.existsSync(rotativoDir)) {
        logger.error('Directorio de rotativo no encontrado', { rotativoDir });
        return { fileSummaries: [], sessionSummaries: [] };
    }

    const files = fs
        .readdirSync(rotativoDir)
        .filter((file) => file.toLowerCase().endsWith('.txt'))
        .sort((a, b) => a.localeCompare(b));

    if (files.length === 0) {
        logger.warn('No hay archivos .txt de rotativo en el directorio', { rotativoDir });
        return { fileSummaries: [], sessionSummaries: [] };
    }

    console.log(`[RotativoSummary] Analizando ${files.length} archivo(s) en ${rotativoDir}`);

    const aggregateBySession = new Map<number, SessionAggregate>();
    const fileSummaries: Array<{
        fileName: string;
        sessions: {
            sessionId: number;
            headerTimestamp: string | null;
            firstTimestamp: string | null;
            lastTimestamp: string | null;
            sampleCount: number;
            duration: string;
            maxGap: string;
            meanGap: string;
            states: Record<string, number>;
            issues: string[];
        }[];
    }> = [];

    for (const file of files) {
        const filePath = path.join(rotativoDir, file);
        console.log(`[RotativoSummary] Procesando ${file}...`);
        const blocks = parseRotativoFile(filePath);
        const summaries = blocks.map(summarizeBlock);

        fileSummaries.push({
            fileName: file,
            sessions: summaries.map((summary) => ({
                sessionId: summary.sessionId,
                headerTimestamp: summary.headerTimestamp?.toISOString() ?? null,
                firstTimestamp: summary.firstTimestamp?.toISOString() ?? null,
                lastTimestamp: summary.lastTimestamp?.toISOString() ?? null,
                sampleCount: summary.sampleCount,
                duration: formatDuration(summary.totalDurationMs > 0 ? summary.totalDurationMs / 1000 : null),
                maxGap: formatDuration(summary.maxGapMs ? summary.maxGapMs / 1000 : null),
                meanGap: formatDuration(summary.averageGapMs ? summary.averageGapMs / 1000 : null),
                states: Object.fromEntries(summary.states),
                issues: summary.issues
            }))
        });

        for (const summary of summaries) {
            mergeSummaries(aggregateBySession, summary);
        }
    }

    const sortedSessions = [...aggregateBySession.values()].sort(
        (a, b) => a.sessionId - b.sessionId
    );

    const sessionSummaries = sortedSessions.map((session) => ({
        sessionId: session.sessionId,
        files: [...session.files],
        blocks: session.blocks,
        totalSamples: session.totalSamples,
        firstTimestamp: session.firstTimestamp?.toISOString() ?? null,
        lastTimestamp: session.lastTimestamp?.toISOString() ?? null,
        totalDuration: session.firstTimestamp && session.lastTimestamp
            ? formatDuration((session.lastTimestamp.getTime() - session.firstTimestamp.getTime()) / 1000)
            : 'N/A',
        states: Object.fromEntries(session.states),
        maxGap: formatDuration(session.maxGapMs > 0 ? session.maxGapMs / 1000 : null),
        issues: [...session.issues.entries()].map(([issue, count]) => ({ issue, count }))
    }));

    return { fileSummaries, sessionSummaries };
}

function main(): void {
    const [, , vehicleArg] = process.argv;
    const vehicleId = vehicleArg && vehicleArg.trim().length > 0 ? vehicleArg.trim() : 'DOBACK028';
    try {
        const result = summarizeVehicleRotativo(vehicleId);
        ensureDir(OUTPUT_DIR);
        const outputPath = path.join(OUTPUT_DIR, `resumen-rotativo-${vehicleId}.json`);
        fs.writeFileSync(
            outputPath,
            JSON.stringify(
                {
                    vehicleId,
                    generatedAt: new Date().toISOString(),
                    fileSummaries: result.fileSummaries,
                    sessionSummaries: result.sessionSummaries
                },
                null,
                2
            ),
            'utf8'
        );
        console.log(`[RotativoSummary] Resumen generado en ${outputPath}`);
        console.log(`[RotativoSummary] Sesiones analizadas: ${result.sessionSummaries.length}`);
    } catch (error) {
        console.error('[RotativoSummary] Error al generar el resumen:', error);
        process.exitCode = 1;
    }
}

main();

