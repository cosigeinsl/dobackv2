import React from 'react';
import { useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { designTokens } from '../designTokens';

interface PageHeaderProps {
    title: string;
    backTo?: string;
    action?: React.ReactNode;
    /** Si true, no muestra el botón Volver (ya está en el header superior) */
    hideBack?: boolean;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ title, backTo = '/training/instructor/students', action, hideBack = false }) => {
    const navigate = useNavigate();
    return (
        <Box className="training-page-header" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 0.5 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                {!hideBack && (
                    <Button
                        size="small"
                        startIcon={<ArrowBackIcon sx={{ fontSize: 16 }} />}
                        onClick={() => navigate(backTo)}
                        sx={{
                            minHeight: 44,
                            py: 0.5,
                            px: 0.75,
                            borderRadius: 0,
                            fontSize: '0.75rem',
                            textTransform: 'none',
                            color: 'text.secondary',
                            '&:hover': { color: designTokens.palette.primary.main, bgcolor: 'rgba(13,71,161,0.06)' },
                        }}
                    >
                        Volver
                    </Button>
                )}
                <Typography variant="body1" sx={{ fontFamily: designTokens.typography.fontFamily, color: designTokens.palette.primary.main, fontWeight: 600, fontSize: '0.85rem' }}>
                    {title}
                </Typography>
            </Box>
            {action && <Box sx={{ '& .MuiButton-root': { minHeight: 24, fontSize: '0.75rem', py: 0.25, px: 0.75 } }}>{action}</Box>}
        </Box>
    );
};
