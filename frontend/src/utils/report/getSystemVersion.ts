/**
 * Utilidad para obtener versión del sistema
 */

import packageJson from '../../../package.json';

export interface SystemVersion {
    frontend: string;
    backend: string;
    full: string;
}

/**
 * Obtiene la versión del sistema
 */
export function getSystemVersion(): SystemVersion {
    const frontendVersion = packageJson.version || '0.1.0';
    const backendVersion = '3.0.0'; // Backend version (from backend/package.json)
    
    return {
        frontend: frontendVersion,
        backend: backendVersion,
        full: `DobackSoft V3.0.0 (Frontend: ${frontendVersion}, Backend: ${backendVersion})`
    };
}

/**
 * Genera ID único para reporte
 */
export function generateReportId(): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 9);
    return `RPT-${timestamp}-${random}`;
}

/**
 * Formatea fecha completa para reportes
 */
export function formatFullDate(date: Date = new Date()): string {
    return date.toLocaleString('es-ES', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        timeZoneName: 'short'
    });
}
