import type { ChunkInput, SourceTable } from '../../types/fleetmind';

/**
 * Pure transformation service — no DB or API calls.
 * Converts raw database records into text chunks suitable for embedding.
 */

export function chunkRecord(sourceTable: SourceTable, record: Record<string, unknown>, organizationId: string): ChunkInput {
    const content = formatContent(sourceTable, record);
    const sourceId = String(record.id ?? record.Id ?? '');

    return {
        sourceTable,
        sourceId,
        organizationId,
        content,
        metadata: extractMetadata(sourceTable, record),
        chunkIndex: 0
    };
}

function formatContent(sourceTable: SourceTable, r: Record<string, unknown>): string {
    switch (sourceTable) {
        case 'AdvancedVehicleKPI':
            return formatKPI(r);
        case 'stability_events':
            return formatStabilityEvent(r);
        case 'SpeedViolation':
            return formatSpeedViolation(r);
        case 'SugerenciaIA':
            return formatSugerencia(r);
        case 'MaintenanceRecord':
            return formatMaintenance(r);
        case 'evaluations':
            return formatEvaluation(r);
    }
}

function formatKPI(r: Record<string, unknown>): string {
    const parts = [
        `Vehicle KPI summary for ${fmt(r.date)} —`,
        r.vehicleId ? `Vehicle: ${r.vehicleId}` : null,
        r.distanciaRecorrida ? `Distance: ${r.distanciaRecorrida} km` : null,
        r.tiempoEnMovimiento ? `Moving time: ${r.tiempoEnMovimiento} min` : null,
        r.tiempoEnParque ? `Time in park: ${r.tiempoEnParque} min` : null,
        r.tiempoEnTaller ? `Workshop time: ${r.tiempoEnTaller} min` : null,
        r.eventosCriticos ? `Critical events: ${r.eventosCriticos}` : null,
        r.eventosPeligrosos ? `Dangerous events: ${r.eventosPeligrosos}` : null,
        r.eventosModerados ? `Moderate events: ${r.eventosModerados}` : null,
        r.maxVelocidadAlcanzada ? `Max speed: ${r.maxVelocidadAlcanzada} km/h` : null,
        r.velocidadPromedio ? `Avg speed: ${r.velocidadPromedio} km/h` : null,
        r.excesosVelocidadGraves ? `Severe speed violations: ${r.excesosVelocidadGraves}` : null
    ];
    return parts.filter(Boolean).join('. ');
}

function formatStabilityEvent(r: Record<string, unknown>): string {
    const parts = [
        `Stability event: ${fmt(r.type)}`,
        r.severity ? `Severity: ${r.severity}` : null,
        r.timestamp ? `At: ${fmt(r.timestamp)}` : null,
        r.speed ? `Speed: ${r.speed} km/h` : null,
        r.lateral_accel ? `Lateral accel: ${r.lateral_accel} g` : null,
        r.longitudinal_accel ? `Longitudinal accel: ${r.longitudinal_accel} g` : null,
        r.turn_direction ? `Turn: ${r.turn_direction}` : null,
        r.confidence ? `Confidence: ${r.confidence}` : null
    ];
    return parts.filter(Boolean).join('. ');
}

function formatSpeedViolation(r: Record<string, unknown>): string {
    const parts = [
        `Speed violation: ${fmt(r.violationType)}`,
        r.timestamp ? `At: ${fmt(r.timestamp)}` : null,
        r.speed ? `Speed: ${r.speed} km/h` : null,
        r.speedLimit ? `Limit: ${r.speedLimit} km/h` : null,
        r.excess ? `Excess: ${r.excess} km/h` : null,
        r.roadType ? `Road: ${r.roadType}` : null,
        r.rotativoOn ? `Emergency lights: on` : null
    ];
    return parts.filter(Boolean).join('. ');
}

function formatSugerencia(r: Record<string, unknown>): string {
    const parts = [
        `AI suggestion: ${fmt(r.tipo)}`,
        r.descripcion ? `Description: ${fmt(r.descripcion)}` : null,
        r.sugerencia ? `Recommendation: ${fmt(r.sugerencia)}` : null
    ];
    return parts.filter(Boolean).join('. ');
}

function formatMaintenance(r: Record<string, unknown>): string {
    const parts = [
        `Maintenance record: ${fmt(r.tipo)}`,
        r.descripcion ? `Description: ${fmt(r.descripcion)}` : null,
        r.fecha ? `Date: ${fmt(r.fecha)}` : null,
        r.estado ? `Status: ${r.estado}` : null,
        r.prioridad ? `Priority: ${r.prioridad}` : null,
        r.kilometraje ? `Mileage: ${r.kilometraje} km` : null,
        r.costo ? `Cost: ${r.costo}` : null,
        r.notas ? `Notes: ${fmt(r.notas)}` : null
    ];
    return parts.filter(Boolean).join('. ');
}

function formatEvaluation(r: Record<string, unknown>): string {
    const parts = [
        `Instructor evaluation`,
        r.score ? `Score: ${r.score}` : null,
        r.rating ? `Rating: ${r.rating}` : null,
        r.notes ? `Notes: ${fmt(r.notes)}` : null,
        r.strong_points ? `Strengths: ${fmt(r.strong_points)}` : null,
        r.improvement_areas ? `Improvement areas: ${fmt(r.improvement_areas)}` : null
    ];
    return parts.filter(Boolean).join('. ');
}

function extractMetadata(sourceTable: SourceTable, r: Record<string, unknown>): Record<string, unknown> {
    const base: Record<string, unknown> = { sourceTable };

    if (r.vehicleId) base.vehicleId = r.vehicleId;
    if (r.date) base.date = r.date;
    if (r.timestamp) base.timestamp = r.timestamp;
    if (r.severity) base.severity = r.severity;
    if (r.tipo || r.type) base.type = r.tipo ?? r.type;

    return base;
}

function fmt(val: unknown): string {
    if (val === null || val === undefined) return '';
    if (val instanceof Date) return val.toISOString().split('T')[0];
    return String(val);
}
