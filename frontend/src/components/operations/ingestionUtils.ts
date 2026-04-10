/**
 * Utility functions for the Ingestion Status Dashboard.
 */

import jsPDF from 'jspdf';
import 'jspdf-autotable';
import {
    ProcessingEventDTO,
    ProcessingHealth,
    ProcessingStats,
} from '../../api/processingTracking';
import {
    DatePreset,
    EVENT_TYPE_LABELS,
    PIPELINE_PHASES,
    ROAD_TYPE_LABELS,
    EventGroup,
} from './ingestionTypes';

export function translateRoadType(raw: string): string {
    return ROAD_TYPE_LABELS[raw] || raw.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

export function formatDuration(ms: number | null | undefined): string {
    if (!ms || ms <= 0) return '—';
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
    return `${(ms / 60_000).toFixed(1)}min`;
}

export function formatTimestamp(iso: string): string {
    try {
        return new Date(iso).toLocaleString('es-ES', {
            day: '2-digit', month: '2-digit', year: '2-digit',
            hour: '2-digit', minute: '2-digit', second: '2-digit'
        });
    } catch { return iso; }
}

export function formatNumber(n: number): string {
    return n.toLocaleString('es-ES');
}

export async function exportToPDF(
    events: ProcessingEventDTO[],
    stats: ProcessingStats | null,
    health: ProcessingHealth | null,
    dateRange: string
): Promise<void> {
    const doc = new jsPDF();
    let currentY = 20;

    doc.setFontSize(18);
    doc.text('Pipeline de Ingesta - Estado', 14, currentY);
    currentY += 10;

    doc.setFontSize(10);
    doc.text(`Fecha de exportación: ${new Date().toLocaleString('es-ES')}`, 14, currentY);
    currentY += 6;
    doc.text(`Período: ${dateRange}`, 14, currentY);
    currentY += 6;

    if (health) {
        doc.text(`Estado: ${health.status}`, 14, currentY);
        currentY += 6;
    }
    currentY += 4;

    if (stats) {
        doc.setFontSize(12);
        doc.text('Resumen', 14, currentY);
        currentY += 8;

        doc.setFontSize(10);
        const statsData = [
            ['Total archivos', formatNumber(stats.totalFiles)],
            ['Exitosos', formatNumber(stats.successfulFiles)],
            ['Fallidos', formatNumber(stats.failedFiles)],
            ['Omitidos', formatNumber(stats.skippedFiles)],
            ['Tasa éxito', `${stats.successRate.toFixed(1)}%`],
            ['Puntos de datos', formatNumber(stats.totalDataPoints)]
        ];

        (doc as unknown as { autoTable: (options: unknown) => void }).autoTable({
            startY: currentY,
            head: [['Métrica', 'Valor']],
            body: statsData,
            theme: 'striped',
            headStyles: { fillColor: [13, 71, 161] }
        });

        const table = doc as unknown as { lastAutoTable?: { finalY: number } };
        currentY = (table.lastAutoTable?.finalY || currentY) + 10;
    } else {
        currentY += 10;
    }

    doc.setFontSize(12);
    doc.text('Eventos de Procesamiento (top 50)', 14, currentY);
    currentY += 4;

    const tableData = events.slice(0, 50).map(evt => [
        evt.fileName.length > 25 ? evt.fileName.slice(0, 25) + '...' : evt.fileName,
        evt.status,
        evt.fileType,
        evt.vehicleName || evt.vehicleId?.slice(0, 8) || '—',
        formatNumber(evt.dataPointsProcessed ?? 0),
        formatDuration(evt.processingTime)
    ]);

    (doc as unknown as { autoTable: (options: unknown) => void }).autoTable({
        startY: currentY,
        head: [['Archivo', 'Estado', 'Tipo', 'Vehículo', 'Puntos', 'Tiempo']],
        body: tableData,
        theme: 'striped',
        headStyles: { fillColor: [13, 71, 161] },
        styles: { fontSize: 8 }
    });

    doc.save(`pipeline-status-${new Date().toISOString().split('T')[0]}.pdf`);
}

export function getPhaseIndex(step?: string): number {
    if (!step) return -1;
    const normalized = step.replace('processing.', '');
    const idx = PIPELINE_PHASES.indexOf(normalized as typeof PIPELINE_PHASES[number]);
    return idx >= 0 ? idx : (step === 'failed' ? -1 : 0);
}

export function getDateRange(preset: DatePreset): { startDate?: string; endDate?: string } {
    const now = new Date();

    if (preset === 'custom') return {};

    const ms = preset === '24h' ? 24 * 60 * 60 * 1000
        : preset === '7d' ? 7 * 24 * 60 * 60 * 1000
        : preset === '30d' ? 30 * 24 * 60 * 60 * 1000
        : preset === '90d' ? 90 * 24 * 60 * 60 * 1000
        : preset === '6m' ? 180 * 24 * 60 * 60 * 1000
        : preset === '12m' ? 365 * 24 * 60 * 60 * 1000
        : preset === 'ytd' ? new Date(now.getFullYear(), 0, 1).getTime() - now.getTime()
        : 0;

    return {
        startDate: new Date(now.getTime() - ms).toISOString(),
        endDate: now.toISOString()
    };
}

export function groupEventsByGroupKey(events: ProcessingEventDTO[]): EventGroup[] {
    const groups = new Map<string, ProcessingEventDTO[]>();
    const ungrouped: ProcessingEventDTO[] = [];

    for (const evt of events) {
        const gk = evt.metadata?.groupKey;
        if (gk) {
            const existing = groups.get(gk) || [];
            existing.push(evt);
            groups.set(gk, existing);
        } else {
            ungrouped.push(evt);
        }
    }

    const result: EventGroup[] = [];

    for (const [groupKey, evts] of groups) {
        const successCount = evts.filter(e => e.status === 'COMPLETED').length;
        const failedCount = evts.filter(e => e.status === 'FAILED').length;
        const inProgressCount = evts.filter(e => e.status === 'STARTED' || e.status === 'PROCESSING').length;

        let status: EventGroup['status'] = 'ALL_OK';
        if (inProgressCount > 0) status = 'IN_PROGRESS';
        else if (failedCount === evts.length) status = 'ALL_FAILED';
        else if (failedCount > 0) status = 'PARTIAL';

        result.push({
            groupKey,
            events: evts,
            status,
            totalDataPoints: evts.reduce((s, e) => s + (e.dataPointsProcessed ?? 0), 0),
            totalProcessingTime: Math.max(...evts.map(e => e.processingTime ?? 0)),
            timestamp: evts[0].timestamp,
            vehicleName: evts[0].vehicleName || evts[0].vehicleId?.slice(0, 8) || '—',
            fileCount: evts.length,
            successCount
        });
    }

    for (const evt of ungrouped) {
        result.push({
            groupKey: evt.id,
            events: [evt],
            status: evt.status === 'COMPLETED' ? 'ALL_OK' : evt.status === 'FAILED' ? 'ALL_FAILED' : 'IN_PROGRESS',
            totalDataPoints: evt.dataPointsProcessed ?? 0,
            totalProcessingTime: evt.processingTime ?? 0,
            timestamp: evt.timestamp,
            vehicleName: evt.vehicleName || evt.vehicleId?.slice(0, 8) || '—',
            fileCount: 1,
            successCount: evt.status === 'COMPLETED' ? 1 : 0
        });
    }

    return result;
}

/** Parses composite type "SEVERITY:tipo1,tipo2,..." into individual types */
export function parseCompositeType(type: string): { primary: string; all: string[] } {
    if (type.includes(':')) {
        const afterColon = type.split(':').slice(1).join(':');
        const all = afterColon.split(',').map(t => t.trim()).filter(Boolean);
        return { primary: all[0] || type, all };
    }
    if (type.includes(',')) {
        const all = type.split(',').map(t => t.trim()).filter(Boolean);
        return { primary: all[0] || type, all };
    }
    return { primary: type, all: [type] };
}

export function normalizeEventType(type: string): string {
    const { primary } = parseCompositeType(type);
    return EVENT_TYPE_LABELS[primary] || primary.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}
