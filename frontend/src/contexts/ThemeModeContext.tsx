import CssBaseline from '@mui/material/CssBaseline';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import React, { createContext, useContext, useMemo, useState } from 'react';
import { palette, shadows, borderRadius, spacing, transitions } from '../theme/designTokens';

interface ColorModeContextProps {
    mode: 'light' | 'dark';
    toggleColorMode: () => void;
}

const ColorModeContext = createContext<ColorModeContextProps>({ mode: 'light', toggleColorMode: () => { /* noop */ } });

export const useColorMode = () => useContext(ColorModeContext);

/** Tipografía nivel mundial: Plus Jakarta / DM Sans (títulos), Source Sans 3 (cuerpo) */
const fontHeading = '"Plus Jakarta Sans", "DM Sans", sans-serif';
const fontBody = '"Source Sans 3", sans-serif';

export const ThemeModeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [mode, setMode] = useState<'light' | 'dark'>(() => {
        const stored = localStorage.getItem('themeMode');
        return stored === 'dark' ? 'dark' : 'light';
    });

    const colorMode = React.useMemo(() => ({
        mode,
        toggleColorMode: () => {
            setMode((prev) => {
                const next = prev === 'light' ? 'dark' : 'light';
                localStorage.setItem('themeMode', next);
                return next;
            });
        }
    }), [mode]);

    const theme = useMemo(() => createTheme({
        palette: {
            mode,
            primary: palette.primary,
            secondary: palette.secondary,
            error: { main: palette.error },
            warning: { main: palette.warning },
            success: { main: palette.success },
            info: { main: palette.info },
            background: {
                default: mode === 'dark' ? '#121212' : '#ffffff',
                paper: mode === 'dark' ? '#1d1d1d' : '#ffffff'
            }
        },
        typography: {
            fontFamily: fontBody,
            h1: { fontFamily: fontHeading, fontWeight: 700 },
            h2: { fontFamily: fontHeading, fontWeight: 600 },
            h3: { fontFamily: fontHeading, fontWeight: 600 },
            h4: { fontFamily: fontHeading, fontWeight: 600 },
            h5: { fontFamily: fontHeading, fontWeight: 600 },
            h6: { fontFamily: fontHeading, fontWeight: 600 },
            subtitle1: { fontFamily: fontBody, fontSize: '1rem' },
            body1: { fontFamily: fontBody, fontSize: '0.9375rem', lineHeight: 1.5 },
            body2: { fontFamily: fontBody, fontSize: '0.875rem' },
        },
        spacing: 8,
        shape: {
            borderRadius: borderRadius.md
        },
        components: {
            MuiCssBaseline: {
                styleOverrides: {
                    body: {
                        margin: 0,
                        padding: 0,
                        overflow: 'hidden',
                        backgroundColor: mode === 'dark' ? '#121212' : '#ffffff'
                    },
                    html: {
                        margin: 0,
                        padding: 0,
                        backgroundColor: mode === 'dark' ? '#121212' : '#ffffff'
                    },
                    '#root': {
                        backgroundColor: mode === 'dark' ? '#121212' : '#ffffff'
                    }
                }
            },
            MuiCard: {
                styleOverrides: {
                    root: {
                        boxShadow: shadows.card,
                        borderRadius: borderRadius.md,
                        transition: `box-shadow ${transitions.card}, transform ${transitions.card}`,
                        '&:hover': {
                            boxShadow: shadows.cardHover,
                        },
                    },
                },
            },
            MuiCardContent: {
                styleOverrides: {
                    root: {
                        padding: spacing.md,
                        '&:last-child': { paddingBottom: spacing.md },
                    },
                },
            },
            MuiButton: {
                styleOverrides: {
                    root: {
                        textTransform: 'none',
                        borderRadius: borderRadius.md,
                        transition: `all ${transitions.default}`,
                    },
                },
            },
            MuiPaper: {
                styleOverrides: {
                    root: {
                        transition: `box-shadow ${transitions.default}`,
                    },
                },
            },
            MuiPopper: {
                defaultProps: {
                    container: () => document.body,
                },
            },
        }
    }), [mode]);

    React.useEffect(() => {
        const bg = mode === 'dark' ? '#121212' : '#ffffff';
        document.body.style.backgroundColor = bg;
        document.body.style.color = mode === 'dark' ? '#ffffff' : '#000000';
        document.documentElement.classList.toggle('dark', mode === 'dark');
    }, [mode]);

    return (
        <ColorModeContext.Provider value={colorMode}>
            <ThemeProvider theme={theme}>
                <CssBaseline />
                {children}
            </ThemeProvider>
        </ColorModeContext.Provider>
    );
}; 