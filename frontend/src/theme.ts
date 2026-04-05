import { createTheme } from '@mui/material/styles';
import { palette, shadows, borderRadius } from './theme/designTokens';

const theme = createTheme({
    breakpoints: {
        values: {
            xs: 0,
            sm: 640,
            md: 768,
            lg: 1024,
            xl: 1280,
        },
    },
    palette: {
        mode: 'light',
        primary: palette.primary,
        secondary: palette.secondary,
        error: {
            main: palette.error,
            light: '#e57373',
            dark: '#d32f2f',
        },
        warning: {
            main: palette.warning,
            light: '#ffb74d',
            dark: '#f57c00',
        },
        info: {
            main: palette.info,
            light: '#64b5f6',
            dark: '#1976d2',
        },
        success: {
            main: palette.success,
            light: '#81c784',
            dark: '#388e3c',
        },
        background: {
            default: '#ffffff',
            paper: '#ffffff',
        },
    },
    components: {
        MuiCard: {
            styleOverrides: {
                root: {
                    boxShadow: shadows.card,
                    borderRadius: borderRadius.md,
                },
            },
        },
        MuiCardContent: {
            styleOverrides: {
                root: {
                    '&:last-child': {
                        paddingBottom: 16,
                    },
                },
            },
        },
        MuiButton: {
            styleOverrides: {
                root: {
                    textTransform: 'none',
                    borderRadius: borderRadius.md,
                },
            },
        },
        MuiTableCell: {
            styleOverrides: {
                root: {
                    padding: '12px 16px',
                },
                head: {
                    fontWeight: 600,
                    backgroundColor: '#f5f5f5',
                },
                body: {
                    '&:hover': {
                        backgroundColor: 'rgba(0, 0, 0, 0.04)',
                    },
                },
            },
        },
        MuiTableRow: {
            styleOverrides: {
                root: {
                    '&:nth-of-type(even)': {
                        backgroundColor: 'rgba(0, 0, 0, 0.02)',
                    },
                    '&:hover': {
                        backgroundColor: 'rgba(0, 0, 0, 0.04)',
                    },
                },
            },
        },
    },
    typography: {
        fontFamily: '"Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
        h6: {
            fontWeight: 600,
        },
        subtitle1: {
            fontSize: '1rem',
        },
        body1: {
            fontSize: '0.875rem',
        },
    },
    shape: {
        borderRadius: borderRadius.md,
    },
});

export default theme; 