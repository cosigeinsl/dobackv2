/**
 * PDF Engine — Branding, colores y estilos corporativos
 *
 * Fuente única de verdad para toda la estética de PDFs.
 * Consolidado desde backend/src/utils/pdfBranding.ts
 */

import type { RGB, FontStyle, BoxStyle } from './types';

// ────────────────────────────────────────
// Paleta de colores
// ────────────────────────────────────────

export const COLORS = {
    primary:       [30, 58, 138]   as RGB,  // Azul corporativo
    primaryLight:  [59, 130, 246]  as RGB,  // Azul acento
    secondary:     [71, 85, 105]   as RGB,  // Gris
    success:       [34, 197, 94]   as RGB,  // Verde
    warning:       [251, 146, 60]  as RGB,  // Naranja
    danger:        [239, 68, 68]   as RGB,  // Rojo
    info:          [59, 130, 246]  as RGB,  // Azul info
    text:          [15, 23, 42]    as RGB,  // Texto principal
    textSecondary: [100, 116, 139] as RGB,  // Texto secundario
    textMuted:     [148, 163, 184] as RGB,  // Texto tenue
    border:        [226, 232, 240] as RGB,  // Bordes
    borderLight:   [241, 245, 249] as RGB,  // Bordes suaves
    background:    [248, 250, 252] as RGB,  // Fondo alterno filas
    white:         [255, 255, 255] as RGB,
    black:         [0, 0, 0]       as RGB,
} as const;

// ────────────────────────────────────────
// Colores por severidad
// ────────────────────────────────────────

export const SEVERITY_COLORS: Record<string, RGB> = {
    GRAVE:    COLORS.danger,
    MODERADA: COLORS.warning,
    LEVE:     [234, 179, 8],   // Amarillo
};

export const SEVERITY_BG_COLORS: Record<string, RGB> = {
    GRAVE:    [254, 226, 226],   // Rojo claro
    MODERADA: [255, 237, 213],   // Naranja claro
    LEVE:     [254, 249, 195],   // Amarillo claro
};

// ────────────────────────────────────────
// Colores para comparador
// ────────────────────────────────────────

export const COMPARATOR_COLORS = {
    sessionA: [59, 130, 246] as RGB,   // Azul
    sessionB: [239, 68, 68]  as RGB,   // Rojo
    better:   COLORS.success,
    worse:    COLORS.danger,
    neutral:  COLORS.secondary,
} as const;

// ────────────────────────────────────────
// Colores para mapa
// ────────────────────────────────────────

export const MAP_COLORS = {
    routeDefault: '#1E3A8A',   // Azul oscuro (hex para SVG)
    routeA:       '#3B82F6',   // Azul
    routeB:       '#EF4444',   // Rojo
    startMarker:  '#22C55E',   // Verde
    endMarker:    '#EF4444',   // Rojo
    eventGrave:   '#EF4444',
    eventModerada:'#FB923C',
    eventLeve:    '#EAB308',
} as const;

// ────────────────────────────────────────
// Tamaños de fuente (puntos PDFKit)
// ────────────────────────────────────────

export const FONT_SIZES = {
    coverTitle:    28,
    coverSubtitle: 16,
    sectionTitle:  14,
    subsectionTitle: 11,
    body:          9,
    bodySmall:     8,
    caption:       7,
    tiny:          6,
    kpiValue:      18,
    kpiLabel:      8,
    tableHeader:   8,
    tableCell:     7.5,
} as const;

// ────────────────────────────────────────
// Estilos de fuente predefinidos
// ────────────────────────────────────────

export const FONTS: Record<string, FontStyle> = {
    coverTitle:     { family: 'Helvetica', style: 'bold',   size: FONT_SIZES.coverTitle,     color: COLORS.white },
    coverSubtitle:  { family: 'Helvetica', style: 'normal', size: FONT_SIZES.coverSubtitle,  color: COLORS.white },
    sectionTitle:   { family: 'Helvetica', style: 'bold',   size: FONT_SIZES.sectionTitle,   color: COLORS.primary },
    subsectionTitle:{ family: 'Helvetica', style: 'bold',   size: FONT_SIZES.subsectionTitle, color: COLORS.text },
    body:           { family: 'Helvetica', style: 'normal', size: FONT_SIZES.body,           color: COLORS.text },
    bodyBold:       { family: 'Helvetica', style: 'bold',   size: FONT_SIZES.body,           color: COLORS.text },
    bodySmall:      { family: 'Helvetica', style: 'normal', size: FONT_SIZES.bodySmall,      color: COLORS.textSecondary },
    caption:        { family: 'Helvetica', style: 'normal', size: FONT_SIZES.caption,        color: COLORS.textMuted },
    tableHeader:    { family: 'Helvetica', style: 'bold',   size: FONT_SIZES.tableHeader,    color: COLORS.white },
    tableCell:      { family: 'Helvetica', style: 'normal', size: FONT_SIZES.tableCell,      color: COLORS.text },
    kpiValue:       { family: 'Helvetica', style: 'bold',   size: FONT_SIZES.kpiValue,       color: COLORS.primary },
    kpiLabel:       { family: 'Helvetica', style: 'normal', size: FONT_SIZES.kpiLabel,       color: COLORS.textSecondary },
};

// ────────────────────────────────────────
// Estilos de caja predefinidos
// ────────────────────────────────────────

export const BOX_STYLES: Record<string, BoxStyle> = {
    coverBanner: {
        backgroundColor: COLORS.primary,
    },
    sectionHeader: {
        borderColor: COLORS.primary,
        borderWidth: 1.5,
    },
    tableHeaderRow: {
        backgroundColor: COLORS.primary,
    },
    tableAlternateRow: {
        backgroundColor: COLORS.background,
    },
    kpiCard: {
        backgroundColor: COLORS.white,
        borderColor: COLORS.border,
        borderWidth: 0.5,
        borderRadius: 3,
        padding: 8,
    },
    warningBox: {
        backgroundColor: [255, 251, 235] as RGB,   // Amarillo pálido
        borderColor: COLORS.warning,
        borderWidth: 0.5,
    },
    dangerBox: {
        backgroundColor: [254, 242, 242] as RGB,   // Rojo pálido
        borderColor: COLORS.danger,
        borderWidth: 0.5,
    },
};

// ────────────────────────────────────────
// Empresa / sistema
// ────────────────────────────────────────

export const COMPANY = {
    name: 'DobackSoft',
    product: 'StabilSafe V3',
    tagline: 'Sistema de Gestión de Flotas',
    website: 'www.dobacksoft.com',
} as const;

// ────────────────────────────────────────
// Helpers
// ────────────────────────────────────────

/** Convierte RGB a string "r,g,b" para PDFKit fillColor/strokeColor */
export function rgb(color: RGB): string {
    return `rgb(${color[0]},${color[1]},${color[2]})`;
}

/** Convierte RGB a hex "#RRGGBB" para SVG */
export function rgbToHex(color: RGB): string {
    return '#' + color.map(c => c.toString(16).padStart(2, '0')).join('');
}

/** Devuelve el color de severidad */
export function severityColor(severity: string): RGB {
    return SEVERITY_COLORS[severity] ?? COLORS.textSecondary;
}

/** Devuelve el fondo de severidad */
export function severityBgColor(severity: string): RGB {
    return SEVERITY_BG_COLORS[severity] ?? COLORS.background;
}
