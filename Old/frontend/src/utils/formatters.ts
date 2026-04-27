/**
 * ✅ FASE 4 - PUNTO 8: Formateadores globales unificados
 * 
 * Módulo centralizado para formatear tiempos, distancias, índices, porcentajes y severidades
 * en toda la aplicación. Elimina duplicación de código y asegura consistencia visual.
 */

import { getStabilitySeverityColor, getSpeedSeverityColor, SEVERITY_COLORS_STABILITY, SEVERITY_COLORS_SPEED as _SEVERITY_COLORS_SPEED_UNUSED } from '../constants/severityColors';

/**
 * Formatea duración en segundos a formato HH:MM:SS
 * @param seconds - Duración en segundos
 * @returns String en formato "HH:MM:SS" (ej: "01:35:00")
 */
export function formatDuration(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds < 0) {
        return '00:00:00';
    }

    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);

    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Formatea duración en segundos a formato abreviado
 * @param seconds - Duración en segundos
 * @returns String en formato "1h 35m", "45m", "3h" (sin segundos)
 */
export function formatShortDuration(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds < 0) {
        return '0m';
    }

    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);

    if (hours > 0 && minutes > 0) {
        return `${hours}h ${minutes}m`;
    } else if (hours > 0) {
        return `${hours}h`;
    } else {
        return `${minutes}m`;
    }
}

/**
 * Formatea distancia en metros o kilómetros
 * @param metersOrKm - Distancia en metros o kilómetros
 * @param options - Opciones de formato
 * @param options.inputUnit - Unidad de entrada ('m' o 'km'). Por defecto detecta automáticamente
 * @returns String formateado: "XXX m" o "X.XX km"
 */
export function formatDistance(
    metersOrKm: number,
    options?: { inputUnit?: 'm' | 'km' }
): string {
    if (!Number.isFinite(metersOrKm) || metersOrKm < 0) {
        return '0 m';
    }

    const inputUnit = options?.inputUnit;
    let meters: number;

    // Si no se especifica unidad, asumimos que valores >= 1000 son km, < 1000 son m
    if (!inputUnit) {
        if (metersOrKm >= 1000) {
            meters = metersOrKm * 1000; // Asumimos que viene en km
        } else {
            meters = metersOrKm; // Asumimos que viene en m
        }
    } else if (inputUnit === 'km') {
        meters = metersOrKm * 1000;
    } else {
        meters = metersOrKm;
    }

    if (meters >= 1000) {
        const km = meters / 1000;
        return `${km.toFixed(2)} km`;
    } else {
        return `${Math.round(meters)} m`;
    }
}

/**
 * Formatea porcentaje
 * @param value - Valor numérico (0-100 o 0-1)
 * @param options - Opciones de formato
 * @param options.decimals - Número de decimales (por defecto 1)
 * @param options.inputRange - Rango de entrada ('0-100' o '0-1'). Por defecto detecta automáticamente
 * @returns String formateado: "74.5 %"
 */
export function formatPercentage(
    value: number,
    options?: { decimals?: number; inputRange?: '0-100' | '0-1' }
): string {
    if (!Number.isFinite(value)) {
        return '0.0 %';
    }

    const decimals = options?.decimals ?? 1;
    const inputRange = options?.inputRange;

    let percentage: number;
    if (inputRange === '0-1') {
        percentage = value * 100;
    } else if (inputRange === '0-100') {
        percentage = value;
    } else {
        // Auto-detección: si el valor es <= 1, asumimos rango 0-1
        percentage = value <= 1 ? value * 100 : value;
    }

    return `${percentage.toFixed(decimals)} %`;
}

/**
 * Formatea índice de estabilidad (SI) como porcentaje
 * @param si - Índice de estabilidad en rango 0-1
 * @returns String formateado: "75.3 %"
 */
export function formatStabilityIndex(si: number): string {
    if (!Number.isFinite(si) || si < 0 || si > 1) {
        return '0.0 %';
    }

    return formatPercentage(si, { decimals: 1, inputRange: '0-1' });
}

/**
 * Clasifica índice de estabilidad (SI) en categorías
 * @param si - Índice de estabilidad en rango 0-1
 * @returns Categoría: 'critico' | 'bajo' | 'medio' | 'alto' | 'excelente'
 */
export function classifyStabilityIndex(
    si: number
): 'critico' | 'bajo' | 'medio' | 'alto' | 'excelente' {
    if (!Number.isFinite(si) || si < 0) {
        return 'critico';
    }

    if (si < 0.20) {
        return 'critico';
    } else if (si < 0.35) {
        return 'bajo';
    } else if (si < 0.60) {
        return 'medio';
    } else if (si < 0.80) {
        return 'alto';
    } else {
        return 'excelente';
    }
}

/**
 * Formatea etiqueta de severidad en español
 * @param severity - Severidad: 'grave' | 'moderada' | 'leve'
 * @param lang - Idioma (por defecto 'es')
 * @returns String formateado: "Grave", "Moderada", "Leve"
 */
export function formatSeverityLabel(
    severity: 'grave' | 'moderada' | 'leve',
    lang: 'es' = 'es'
): string {
    if (lang === 'es') {
        switch (severity) {
            case 'grave':
                return 'Grave';
            case 'moderada':
                return 'Moderada';
            case 'leve':
                return 'Leve';
            default:
                return severity;
        }
    }

    // Por ahora solo soportamos español
    return severity;
}

/**
 * Obtiene color de severidad (estabilidad). Unificado con leyenda, popups y pastillas.
 * @param severity - Severidad: 'grave' | 'moderada' | 'leve'
 * @returns Color hexadecimal (grave #dc2626, moderada #ea580c, leve #ca8a04)
 */
export function getSeverityColor(severity: 'grave' | 'moderada' | 'leve'): string {
    if (severity === 'grave') return SEVERITY_COLORS_STABILITY.grave.main;
    if (severity === 'moderada') return SEVERITY_COLORS_STABILITY.moderada.main;
    if (severity === 'leve') return SEVERITY_COLORS_STABILITY.leve.main;
    return '#757575';
}

/**
 * Color de severidad por tipo de evento (estabilidad o velocidad).
 * @param severity - Severidad: 'grave' | 'moderada' | 'leve' o string
 * @param type - 'stability' (rojo/naranja/amarillo) o 'speed' (azules)
 */
export function getSeverityColorByType(severity: string, type: 'stability' | 'speed'): string {
    return type === 'speed' ? getSpeedSeverityColor(severity) : getStabilitySeverityColor(severity);
}

/**
 * Obtiene color de severidad con opacidad (para backgrounds)
 * @param severity - Severidad: 'grave' | 'moderada' | 'leve'
 * @param opacity - Opacidad 0-1 (por defecto 0.1)
 * @returns Color hexadecimal con opacidad (ej: "#d32f2f1a")
 */
export function getSeverityColorWithOpacity(
    severity: 'grave' | 'moderada' | 'leve',
    opacity = 0.1
): string {
    const color = getSeverityColor(severity);
    const alpha = Math.round(opacity * 255).toString(16).padStart(2, '0');
    return `${color}${alpha}`;
}

/**
 * Formatea número con separadores de miles
 * @param value - Número a formatear
 * @param decimals - Número de decimales (por defecto 0)
 * @returns String formateado: "1,234.56"
 */
export function formatNumber(value: number, decimals = 0): string {
    if (!Number.isFinite(value)) {
        return '0';
    }

    return value.toLocaleString('es-ES', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
    });
}

/**
 * Formatea timestamp a string legible
 * @param timestamp - Timestamp (string, number, Date o null/undefined)
 * @returns String formateado: "01/12/2025, 14:30:00" o "N/A" si es inválido
 */
export function formatTimestamp(
    timestamp: string | number | Date | null | undefined
): string {
    if (!timestamp) {
        return 'N/A';
    }

    try {
        const date = new Date(timestamp);
        if (isNaN(date.getTime())) {
            return 'N/A';
        }

        return date.toLocaleString('es-ES', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
    } catch {
        return 'N/A';
    }
}

/**
 * Formatea fecha y hora completa en español
 * @param date - Fecha a formatear (Date, string o timestamp)
 * @returns String formateado: "20/12/2025, 14:30:45"
 */
export function formatDateTime(date: string | number | Date | null | undefined): string {
    if (!date) {
        return 'N/A';
    }

    try {
        const dateObj = typeof date === 'string' || typeof date === 'number' 
            ? new Date(date) 
            : date;
        
        if (isNaN(dateObj.getTime())) {
            return 'N/A';
        }

        return dateObj.toLocaleString('es-ES', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
    } catch {
        return 'N/A';
    }
}

/**
 * Formatea solo la fecha en español
 * @param date - Fecha a formatear (Date, string o timestamp)
 * @returns String formateado: "20/12/2025"
 */
export function formatDate(date: string | number | Date | null | undefined): string {
    if (!date) {
        return 'N/A';
    }

    try {
        const dateObj = typeof date === 'string' || typeof date === 'number' 
            ? new Date(date) 
            : date;
        
        if (isNaN(dateObj.getTime())) {
            return 'N/A';
        }

        return dateObj.toLocaleDateString('es-ES', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        });
    } catch {
        return 'N/A';
    }
}

/**
 * Formatea solo la hora en español
 * @param date - Fecha a formatear (Date, string o timestamp)
 * @returns String formateado: "14:30"
 */
export function formatTimeOnly(date: string | number | Date | null | undefined): string {
    if (!date) {
        return 'N/A';
    }

    try {
        const dateObj = typeof date === 'string' || typeof date === 'number' 
            ? new Date(date) 
            : date;
        
        if (isNaN(dateObj.getTime())) {
            return 'N/A';
        }

        return dateObj.toLocaleTimeString('es-ES', {
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch {
        return 'N/A';
    }
}

/**
 * Formatea velocidad en km/h
 * @param speed - Velocidad en km/h (number, null o undefined)
 * @returns String formateado: "45.5 km/h" o "Sin datos" si es inválido
 */
export function formatSpeed(speed: number | null | undefined): string {
    if (speed === null || speed === undefined || !Number.isFinite(speed)) {
        return 'Sin datos';
    }
    return `${speed.toFixed(1)} km/h`;
}

