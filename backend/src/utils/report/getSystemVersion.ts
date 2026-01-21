/**
 * Utilidad para obtener versión del sistema (Backend)
 */

import * as fs from 'fs';
import * as path from 'path';

export interface SystemVersion {
    backend: string;
    frontend: string;
    full: string;
}

/**
 * Obtiene la versión del sistema desde package.json
 */
export function getSystemVersion(): SystemVersion {
    try {
        const packagePath = path.resolve(__dirname, '../../../package.json');
        const packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf-8'));
        const backendVersion = packageJson.version || '3.0.0';
        const frontendVersion = '0.1.0'; // Frontend version
        
        return {
            backend: backendVersion,
            frontend: frontendVersion,
            full: `DobackSoft V3.0.0 (Backend: ${backendVersion}, Frontend: ${frontendVersion})`
        };
    } catch (error) {
        // Fallback si no se puede leer package.json
        return {
            backend: '3.0.0',
            frontend: '0.1.0',
            full: 'DobackSoft V3.0.0'
        };
    }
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
