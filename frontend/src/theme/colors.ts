/**
 * Constantes de colores estandarizadas basadas en MUI Theme
 * 
 * Usar estas constantes en lugar de colores hardcodeados para mantener
 * consistencia visual en toda la aplicación.
 */

import { Theme } from '@mui/material/styles';

export const getThemeColors = (theme: Theme) => ({
    // Colores principales
    primary: {
        main: theme.palette.primary.main,
        light: theme.palette.primary.light,
        dark: theme.palette.primary.dark,
        contrastText: theme.palette.primary.contrastText,
    },
    
    // Colores de estado
    success: {
        main: theme.palette.success.main,
        light: theme.palette.success.light,
        dark: theme.palette.success.dark,
        bg: theme.palette.mode === 'dark' 
            ? 'rgba(76, 175, 80, 0.1)' 
            : 'rgba(76, 175, 80, 0.1)',
    },
    
    warning: {
        main: theme.palette.warning.main,
        light: theme.palette.warning.light,
        dark: theme.palette.warning.dark,
        bg: theme.palette.mode === 'dark'
            ? 'rgba(255, 152, 0, 0.1)'
            : 'rgba(255, 152, 0, 0.1)',
    },
    
    error: {
        main: theme.palette.error.main,
        light: theme.palette.error.light,
        dark: theme.palette.error.dark,
        bg: theme.palette.mode === 'dark'
            ? 'rgba(244, 67, 54, 0.1)'
            : 'rgba(244, 67, 54, 0.1)',
    },
    
    info: {
        main: theme.palette.info.main,
        light: theme.palette.info.light,
        dark: theme.palette.info.dark,
        bg: theme.palette.mode === 'dark'
            ? 'rgba(33, 150, 243, 0.1)'
            : 'rgba(33, 150, 243, 0.1)',
    },
    
    // Colores de fondo
    background: {
        default: theme.palette.background.default,
        paper: theme.palette.background.paper,
        grey: theme.palette.mode === 'dark' ? '#1E293B' : '#F8FAFC',
        light: theme.palette.mode === 'dark' ? '#0F172A' : '#F1F5F9',
    },
    
    // Colores de texto
    text: {
        primary: theme.palette.text.primary,
        secondary: theme.palette.text.secondary,
        disabled: theme.palette.text.disabled,
        hint: (theme.palette.text as { hint?: string }).hint ?? theme.palette.text.secondary,
    },
    
    // Colores de borde
    border: {
        default: theme.palette.mode === 'dark' ? '#334155' : '#E2E8F0',
        light: theme.palette.mode === 'dark' ? '#475569' : '#F1F5F9',
        dark: theme.palette.mode === 'dark' ? '#1E293B' : '#CBD5E1',
    },
    
    // Colores para gráficas (Chart.js compatible)
    chart: {
        blue: 'rgba(33, 150, 243, 0.8)',
        yellow: 'rgba(255, 193, 7, 0.8)',
        red: 'rgba(244, 67, 54, 0.8)',
        orange: 'rgba(255, 152, 0, 0.8)',
        green: 'rgba(76, 175, 80, 0.8)',
        purple: 'rgba(156, 39, 176, 0.8)',
        teal: 'rgba(0, 150, 136, 0.8)',
    },
    
    // Colores para severidad de eventos
    severity: {
        critical: theme.palette.error.main,
        high: theme.palette.error.light,
        medium: theme.palette.warning.main,
        low: theme.palette.info.main,
        normal: theme.palette.success.main,
    },
    
    // Colores para estados operacionales
    operational: {
        parque: 'rgba(33, 150, 243, 0.8)',      // Azul
        taller: 'rgba(255, 193, 7, 0.8)',       // Amarillo
        emergencia: 'rgba(244, 67, 54, 0.8)',   // Rojo
        incendio: 'rgba(255, 152, 0, 0.8)',     // Naranja
        fueraParque: 'rgba(0, 150, 136, 0.8)', // Verde/Teal
    },
});

/**
 * Hook para obtener colores del theme
 */
export const useThemeColors = (theme: Theme) => getThemeColors(theme);

