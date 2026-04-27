/**
 * Colores de severidad unificados para toda la aplicación.
 * Usar en: leyenda del mapa, popups de eventos, pastillas del ranking, marcadores.
 * Estabilidad: grave / moderada / leve (rojo, naranja, amarillo).
 * Velocidad: grave / moderada / leve (azules).
 */

export type SeverityKey = 'grave' | 'moderada' | 'leve';

export interface SeverityColorSet {
    main: string;
    bg: string;
    border: string;
}

/** Estabilidad: eventos de inestabilidad (puntos negros, clusters, popups Est). */
export const SEVERITY_COLORS_STABILITY: Record<SeverityKey, SeverityColorSet> = {
    grave: {
        main: '#dc2626',
        bg: '#fee2e2',
        border: '#dc2626',
    },
    moderada: {
        main: '#ea580c',
        bg: '#ffedd5',
        border: '#ea580c',
    },
    leve: {
        main: '#ca8a04',
        bg: '#fef9c3',
        border: '#ca8a04',
    },
};

/** Velocidad: excesos de velocidad (ranking, popups Vel, marcadores). */
export const SEVERITY_COLORS_SPEED: Record<SeverityKey, SeverityColorSet> = {
    grave: {
        main: '#2563eb',
        bg: '#dbeafe',
        border: '#2563eb',
    },
    moderada: {
        main: '#3b82f6',
        bg: '#dbeafe',
        border: '#3b82f6',
    },
    leve: {
        main: '#60a5fa',
        bg: '#dbeafe',
        border: '#60a5fa',
    },
};

/** Color principal por severidad (estabilidad). Para marcadores y leyenda. Alineado con backend (grave = crítico). */
export function getStabilitySeverityColor(severity: string): string {
    const s = (severity || '').toLowerCase();
    if (s === 'grave' || s === 'critical' || s === 'critica' || s === 'crítica') return SEVERITY_COLORS_STABILITY.grave.main;
    if (s === 'moderada' || s === 'high') return SEVERITY_COLORS_STABILITY.moderada.main;
    return SEVERITY_COLORS_STABILITY.leve.main;
}

/** Color principal por severidad (velocidad). */
export function getSpeedSeverityColor(severity: string): string {
    const s = (severity || '').toLowerCase();
    if (s === 'grave' || s === 'critical') return SEVERITY_COLORS_SPEED.grave.main;
    if (s === 'moderada' || s === 'high') return SEVERITY_COLORS_SPEED.moderada.main;
    return SEVERITY_COLORS_SPEED.leve.main;
}
