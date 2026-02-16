/**
 * Tema compartido para renderizado PDF (colores y etiquetas).
 * Usado por los módulos renderCover, renderMap, renderCharts, renderTables.
 * Alineado con designTokens para consistencia.
 */

import { severityColors } from '../../theme/designTokens';

export const pdfTheme = {
    colors: {
        primary: [30, 58, 138] as [number, number, number],
        secondary: [71, 85, 105] as [number, number, number],
        accent: [59, 130, 246] as [number, number, number],
        success: severityColors.leve.rgb,
        warning: severityColors.moderada.rgb,
        danger: severityColors.grave.rgb,
        info: [59, 130, 246] as [number, number, number],
        light: [248, 250, 252] as [number, number, number],
        border: [226, 232, 240] as [number, number, number],
        text: [15, 23, 42] as [number, number, number],
        textSecondary: [100, 116, 139] as [number, number, number]
    },
    getMapTypeLabel(type: string): string {
        const labels: Record<string, string> = {
            heatmap: 'Mapa de Calor',
            speed: 'Excesos de Velocidad',
            route: 'Recorridos',
            hotspots: 'Puntos Críticos'
        };
        return labels[type] || type;
    }
};

export type PDFTheme = typeof pdfTheme;
