import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import React from 'react';

interface UnifiedStatCardProps {
    title: string;
    value: string | number;
    subtitle?: string;
    icon?: React.ReactNode;
    color?: 'primary' | 'success' | 'warning' | 'error' | 'info';
    trend?: {
        value: number;
        label: string;
        isPositive: boolean;
    };
    onClick?: () => void;
}

/**
 * Tarjeta de estadística unificada para todas las páginas del dashboard
 * Diseño moderno y consistente con efectos visuales mejorados
 */
export const UnifiedStatCard: React.FC<UnifiedStatCardProps> = ({
    title,
    value,
    subtitle,
    icon,
    color = 'primary',
    trend,
    onClick
}) => {
    const theme = useTheme();

    const colorMap = {
        primary: {
            main: theme.palette.primary.main,
            light: theme.palette.primary.light,
            dark: theme.palette.primary.dark,
            bg: 'rgba(37, 99, 235, 0.08)',
            border: theme.palette.primary.main
        },
        success: {
            main: theme.palette.success.main,
            light: theme.palette.success.light,
            dark: theme.palette.success.dark,
            bg: 'rgba(34, 197, 94, 0.08)',
            border: theme.palette.success.main
        },
        warning: {
            main: theme.palette.warning.main,
            light: theme.palette.warning.light,
            dark: theme.palette.warning.dark,
            bg: 'rgba(249, 115, 22, 0.08)',
            border: theme.palette.warning.main
        },
        error: {
            main: theme.palette.error.main,
            light: theme.palette.error.light,
            dark: theme.palette.error.dark,
            bg: 'rgba(239, 68, 68, 0.08)',
            border: theme.palette.error.main
        },
        info: {
            main: theme.palette.info.main,
            light: theme.palette.info.light,
            dark: theme.palette.info.dark,
            bg: 'rgba(59, 130, 246, 0.08)',
            border: theme.palette.info.main
        }
    };

    const colors = colorMap[color];

    return (
        <Card
            onClick={onClick}
            sx={{
                height: '100%',
                minHeight: 140,
                background: 'linear-gradient(135deg, #ffffff 0%, #f8f9fa 100%)',
                border: `2px solid ${colors.border}`,
                borderLeft: `4px solid ${colors.main}`,
                borderRadius: '12px',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.08), 0 1px 3px rgba(0, 0, 0, 0.1)',
                transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                cursor: onClick ? 'pointer' : 'default',
                position: 'relative',
                overflow: 'hidden',
                '&::before': {
                    content: '""',
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: '3px',
                    background: `linear-gradient(90deg, ${colors.light} 0%, ${colors.main} 50%, ${colors.dark} 100%)`,
                    opacity: 0.6
                },
                '&:hover': onClick ? {
                    transform: 'translateY(-4px)',
                    boxShadow: `0 8px 24px rgba(0, 0, 0, 0.12), 0 4px 8px ${colors.bg}`,
                    borderColor: colors.dark
                } : {},
                '&:active': onClick ? {
                    transform: 'translateY(-2px)',
                    boxShadow: `0 4px 12px rgba(0, 0, 0, 0.1), 0 2px 4px ${colors.bg}`
                } : {}
            }}
        >
            <CardContent sx={{ p: 2.5, '&:last-child': { pb: 2.5 } }}>
                <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', mb: 1.5 }}>
                    {icon && (
                        <Box
                            sx={{
                                p: 1.2,
                                borderRadius: '10px',
                                background: colors.bg,
                                color: colors.main,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: 48,
                                height: 48,
                                flexShrink: 0
                            }}
                        >
                            {icon}
                        </Box>
                    )}
                    {trend && (
                        <Box
                            sx={{
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'flex-end',
                                ml: 'auto'
                            }}
                        >
                            <Typography
                                variant="caption"
                                sx={{
                                    color: trend.isPositive ? theme.palette.success.main : theme.palette.error.main,
                                    fontWeight: 600,
                                    fontSize: '0.75rem'
                                }}
                            >
                                {trend.isPositive ? '↑' : '↓'} {Math.abs(trend.value)}%
                            </Typography>
                            <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.7rem' }}>
                                {trend.label}
                            </Typography>
                        </Box>
                    )}
                </Box>

                <Typography
                    variant="h4"
                    sx={{
                        fontWeight: 700,
                        color: colors.main,
                        fontSize: '1.75rem',
                        lineHeight: 1.2,
                        mb: 0.5,
                        fontFamily: theme.typography.fontFamily
                    }}
                >
                    {value}
                </Typography>

                <Typography
                    variant="h6"
                    sx={{
                        fontWeight: 600,
                        color: 'text.primary',
                        fontSize: '0.95rem',
                        mb: subtitle ? 0.5 : 0,
                        lineHeight: 1.3
                    }}
                >
                    {title}
                </Typography>

                {subtitle && (
                    <Typography
                        variant="body2"
                        sx={{
                            color: 'text.secondary',
                            fontSize: '0.8rem',
                            mt: 0.5,
                            lineHeight: 1.4
                        }}
                    >
                        {subtitle}
                    </Typography>
                )}
            </CardContent>
        </Card>
    );
};

