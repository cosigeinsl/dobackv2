/**
 * Sección de Narrativas IA
 * Componente modularizado extraído de SessionsAndRoutesView
 * Carga lazy de narrativas solo cuando se expande
 */

import { ExpandMore as ExpandMoreIcon } from '@mui/icons-material';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, CircularProgress, Typography } from '@mui/material';
import React from 'react';
import { NarrativeViewer } from '../debug/NarrativeViewer';

interface NarrativesSectionProps {
    narrativas: any[];
    loadingNarrativas: boolean;
    errorNarrativas: boolean;
    expanded: boolean;
    onExpandChange: (expanded: boolean) => void;
}

export const NarrativesSection: React.FC<NarrativesSectionProps> = ({
    narrativas,
    loadingNarrativas,
    errorNarrativas,
    expanded,
    onExpandChange
}) => {
    return (
        <Accordion
            expanded={expanded}
            onChange={(_, isExpanded) => onExpandChange(isExpanded)}
            sx={{
                mb: 2,
                '&:before': { display: 'none' },
                boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
            }}
        >
            <AccordionSummary
                expandIcon={<ExpandMoreIcon />}
                sx={{
                    bgcolor: '#f8fafc',
                    borderBottom: '1px solid #e2e8f0',
                    '&:hover': { bgcolor: '#f1f5f9' }
                }}
            >
                <Typography variant="h6" sx={{ fontSize: '1rem', fontWeight: 600 }}>
                    📝 Narrativas IA - Análisis Inteligente
                </Typography>
            </AccordionSummary>
            <AccordionDetails sx={{ p: 3, bgcolor: '#ffffff' }}>
                {loadingNarrativas ? (
                    <Box className="flex items-center justify-center p-8">
                        <CircularProgress size={24} />
                        <Typography variant="body2" className="ml-3 text-slate-600">
                            Generando narrativas con IA...
                        </Typography>
                    </Box>
                ) : errorNarrativas ? (
                    <Alert severity="error">
                        Error cargando narrativas. Intenta recargar la página.
                    </Alert>
                ) : narrativas && narrativas.length > 0 ? (
                    <NarrativeViewer narrativas={narrativas} />
                ) : (
                    <Alert severity="info">
                        No hay narrativas disponibles para este día.
                    </Alert>
                )}
            </AccordionDetails>
        </Accordion>
    );
};
