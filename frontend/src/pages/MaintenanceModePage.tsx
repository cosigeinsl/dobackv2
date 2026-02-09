/**
 * Pantalla de modo mantenimiento: impacto visual alto, profesional y alineada con system.md.
 * Fondo animado sutil, hero con icono y arco de progreso, indicador "Trabajando en ello", entrada escalonada.
 */

import BuildIcon from '@mui/icons-material/Build';
import LogoutIcon from '@mui/icons-material/Logout';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { logger } from '../utils/logger';

const BASE = 8;

export const MaintenanceModePage: React.FC = () => {
    const { logout } = useAuth();
    const navigate = useNavigate();
    const [loggingOut, setLoggingOut] = useState(false);

    const handleLogout = () => {
        if (loggingOut) return;
        setLoggingOut(true);
        logger.info('Cierre de sesión desde pantalla de modo mantenimiento');
        logout();
        navigate('/login', { replace: true });
    };

    return (
        <Box
            sx={{
                width: '100vw',
                minHeight: '100vh',
                position: 'fixed',
                top: 0,
                left: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                p: 3,
                overflow: 'hidden',
                background: 'linear-gradient(165deg, #f8fafc 0%, #f1f5f9 35%, #e2e8f0 70%, #cbd5e1 100%)',
                animation: 'maintenanceBgShift 14s ease-in-out infinite alternate',
                '@keyframes maintenanceBgShift': {
                    '0%': { opacity: 1 },
                    '100%': { opacity: 0.97 },
                },
                '&::before': {
                    content: '""',
                    position: 'absolute',
                    inset: 0,
                    backgroundImage: `
                        radial-gradient(ellipse 80% 50% at 50% -20%, rgba(30, 58, 138, 0.08) 0%, transparent 55%),
                        radial-gradient(circle at 15% 25%, rgba(30, 58, 138, 0.05) 0%, transparent 45%),
                        radial-gradient(circle at 85% 75%, rgba(30, 58, 138, 0.04) 0%, transparent 45%)
                    `,
                    pointerEvents: 'none',
                },
                '&::after': {
                    content: '""',
                    position: 'absolute',
                    inset: 0,
                    backgroundImage: 'radial-gradient(circle, #94a3b8 1px, transparent 1px)',
                    backgroundSize: '28px 28px',
                    opacity: 0.2,
                    pointerEvents: 'none',
                },
            }}
        >
            <Box
                sx={{
                    position: 'relative',
                    width: '100%',
                    maxWidth: 460,
                    overflow: 'hidden',
                    borderRadius: '16px',
                    border: '1px solid rgba(226, 232, 240, 0.9)',
                    boxShadow: `
                        0 1px 3px rgba(0,0,0,0.05),
                        0 8px 24px rgba(30, 58, 138, 0.08),
                        0 0 0 1px rgba(255,255,255,0.5) inset
                    `,
                    bgcolor: '#ffffff',
                    animation: 'maintenanceCardIn 0.5s cubic-bezier(0.22, 1, 0.36, 1) forwards',
                    '@keyframes maintenanceCardIn': {
                        '0%': { opacity: 0, transform: 'translateY(24px) scale(0.98)' },
                        '100%': { opacity: 1, transform: 'translateY(0) scale(1)' },
                    },
                }}
            >
                {/* Cabecera */}
                <Box
                    sx={{
                        px: 2.5,
                        py: 2,
                        background: 'linear-gradient(135deg, #3b82f6 0%, #1e3a8a 50%, #1e40af 100%)',
                        position: 'relative',
                        '&::after': {
                            content: '""',
                            position: 'absolute',
                            bottom: 0,
                            left: 0,
                            right: 0,
                            height: 1,
                            background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent)',
                        },
                    }}
                >
                    <Typography
                        component="h1"
                        variant="subtitle2"
                        sx={{
                            color: '#fff',
                            fontWeight: 700,
                            letterSpacing: '0.08em',
                            textTransform: 'uppercase',
                            textShadow: '0 1px 2px rgba(0,0,0,0.15)',
                        }}
                    >
                        Estado del sistema
                    </Typography>
                </Box>

                <Box
                    sx={{
                        p: BASE * 4,
                        textAlign: 'center',
                        borderLeft: '4px solid #1e3a8a',
                    }}
                >
                    {/* Hero: icono con arco de progreso indeterminado */}
                    <Box
                        sx={{
                            position: 'relative',
                            width: 112,
                            height: 112,
                            mx: 'auto',
                            mb: 2.5,
                            animation: 'maintenanceIconReveal 0.6s ease-out 0.2s both',
                            '@keyframes maintenanceIconReveal': {
                                '0%': { opacity: 0, transform: 'scale(0.85)' },
                                '100%': { opacity: 1, transform: 'scale(1)' },
                            },
                        }}
                    >
                        {/* Arco animado "en progreso" */}
                        <Box
                            sx={{
                                position: 'absolute',
                                inset: -6,
                                borderRadius: '50%',
                                border: '3px solid #e2e8f0',
                                borderTopColor: '#1e3a8a',
                                animation: 'maintenanceSpin 1.2s linear infinite',
                                '@keyframes maintenanceSpin': {
                                    '0%': { transform: 'rotate(0deg)' },
                                    '100%': { transform: 'rotate(360deg)' },
                                },
                            }}
                        />
                        <Box
                            sx={{
                                position: 'absolute',
                                inset: 0,
                                borderRadius: '50%',
                                bgcolor: '#f8fafc',
                                border: '2px solid #e2e8f0',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}
                        >
                            <BuildIcon sx={{ fontSize: 44, color: '#1e3a8a' }} />
                        </Box>
                    </Box>

                    <Typography
                        component="h2"
                        variant="h5"
                        fontWeight={800}
                        sx={{
                            color: '#0f172a',
                            mb: 1.5,
                            letterSpacing: '-0.02em',
                            animation: 'maintenanceTextReveal 0.5s ease-out 0.35s both',
                            '@keyframes maintenanceTextReveal': {
                                '0%': { opacity: 0, transform: 'translateY(8px)' },
                                '100%': { opacity: 1, transform: 'translateY(0)' },
                            },
                        }}
                    >
                        Sistema en mantenimiento
                    </Typography>

                    {/* Indicador "Trabajando en ello" con puntos animados */}
                    <Box
                        sx={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 0.5,
                            mb: 2,
                            animation: 'maintenanceTextReveal 0.5s ease-out 0.45s both',
                        }}
                    >
                        <Typography variant="caption" fontWeight={600} sx={{ color: '#1e3a8a' }}>
                            Trabajando en ello
                        </Typography>
                        <Box
                            component="span"
                            sx={{
                                display: 'inline-flex',
                                gap: 2,
                                '& span': {
                                    width: 4,
                                    height: 4,
                                    borderRadius: '50%',
                                    bgcolor: '#1e3a8a',
                                    animation: 'maintenanceDots 1.2s ease-in-out infinite both',
                                    '&:nth-of-type(1)': { animationDelay: '0s' },
                                    '&:nth-of-type(2)': { animationDelay: '0.2s' },
                                    '&:nth-of-type(3)': { animationDelay: '0.4s' },
                                },
                                '@keyframes maintenanceDots': {
                                    '0%, 80%, 100%': { opacity: 0.3, transform: 'scale(0.9)' },
                                    '40%': { opacity: 1, transform: 'scale(1.1)' },
                                },
                            }}
                        >
                            <span />
                            <span />
                            <span />
                        </Box>
                    </Box>

                    <Typography
                        variant="body2"
                        sx={{
                            color: '#64748b',
                            mb: 3,
                            lineHeight: 1.75,
                            animation: 'maintenanceTextReveal 0.5s ease-out 0.55s both',
                        }}
                    >
                        Estamos aplicando mejoras para que todo funcione aún mejor.
                        <br />
                        <strong>Volveremos en breve.</strong> Gracias por tu paciencia.
                    </Typography>

                    <Button
                        variant="outlined"
                        size="medium"
                        startIcon={<LogoutIcon />}
                        onClick={handleLogout}
                        disabled={loggingOut}
                        sx={{
                            borderColor: '#cbd5e1',
                            color: '#475569',
                            transition: 'all 0.15s ease',
                            animation: 'maintenanceTextReveal 0.5s ease-out 0.65s both',
                            '&:hover': {
                                borderColor: '#1e3a8a',
                                bgcolor: '#eff6ff',
                                color: '#1e3a8a',
                            },
                            '&:focus-visible': {
                                outline: '2px solid #1e3a8a',
                                outlineOffset: 2,
                            },
                            '&.Mui-disabled': {
                                borderColor: '#f1f5f9',
                                color: '#94a3b8',
                            },
                        }}
                    >
                        {loggingOut ? 'Cerrando sesión…' : 'Cerrar sesión'}
                    </Button>
                </Box>

                {/* Barra de progreso indeterminada */}
                <Box
                    sx={{
                        height: 3,
                        background: 'linear-gradient(90deg, #e2e8f0, #cbd5e1)',
                        overflow: 'hidden',
                    }}
                >
                    <Box
                        sx={{
                            height: '100%',
                            width: '40%',
                            background: 'linear-gradient(90deg, transparent, #1e3a8a, transparent)',
                            animation: 'maintenanceProgress 1.8s ease-in-out infinite',
                            '@keyframes maintenanceProgress': {
                                '0%': { transform: 'translateX(-100%)' },
                                '100%': { transform: 'translateX(350%)' },
                            },
                        }}
                    />
                </Box>
            </Box>
        </Box>
    );
};

export default MaintenanceModePage;
