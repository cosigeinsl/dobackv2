/**
 * Tema compartido para renderizado PDF (colores y etiquetas).
 * Usado por los módulos renderCover, renderMap, renderCharts, renderTables.
 */

export const pdfTheme = {
    colors: {
        primary: [30, 58, 138] as [number, number, number],
        secondary: [71, 85, 105] as [number, number, number],
        accent: [59, 130, 246] as [number, number, number],
        success: [34, 197, 94] as [number, number, number],
        warning: [251, 146, 60] as [number, number, number],
        danger: [239, 68, 68] as [number, number, number],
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
