/**
 * Tokens de diseño unificados para DobackSoft (StabilSafe V3).
 * Base para tema MUI, PDF y componentes. Paleta por severidad consistente.
 */

/** Colores por severidad de eventos (grave, moderada, leve) */
export const severityColors = {
  grave: {
    main: '#dc2626',
    light: '#fecaca',
    dark: '#b91c1c',
    rgb: [220, 38, 38] as [number, number, number],
  },
  moderada: {
    main: '#f59e0b',
    light: '#fde68a',
    dark: '#d97706',
    rgb: [245, 158, 11] as [number, number, number],
  },
  leve: {
    main: '#22c55e',
    light: '#bbf7d0',
    dark: '#16a34a',
    rgb: [34, 197, 94] as [number, number, number],
  },
} as const;

/** Paleta semántica principal */
export const palette = {
  primary: {
    main: '#1976d2',
    light: '#42a5f5',
    dark: '#1565c0',
  },
  secondary: {
    main: '#dc004e',
    light: '#ff4081',
    dark: '#c51162',
  },
  error: severityColors.grave.main,
  warning: severityColors.moderada.main,
  success: severityColors.leve.main,
  info: '#2196f3',
} as const;

/** Espaciado (px) - múltiplos de 8 para densidad consistente */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 40,
} as const;

/** Sombras */
export const shadows = {
  card: '0 2px 4px rgba(0,0,0,0.1)',
  cardHover: '0 4px 12px rgba(0,0,0,0.15)',
  elevated: '0 8px 24px rgba(0,0,0,0.12)',
} as const;

/** Radios de borde (px) */
export const borderRadius = {
  sm: 4,
  md: 8,
  lg: 12,
} as const;

/** Transiciones - micro-interacciones ~150ms */
export const transitions = {
  default: '0.15s ease',
  card: '0.15s ease-in-out',
  fast: '0.1s ease',
} as const;
