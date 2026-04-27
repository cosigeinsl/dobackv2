/**
 * Sección de Narrativas IA
 * Componente modularizado extraído de SessionsAndRoutesView
 * Carga lazy de narrativas solo cuando se expande
 */

import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Typography from '@mui/material/Typography';
import React from 'react';
import type { NarrativasMetrics } from '../../types/debug';
import { NarrativeViewer } from '../debug/NarrativeViewer';

interface NarrativasSectionProps {
    narrativas: NarrativasMetrics | null;
    loadingNarrativas: boolean;
    errorNarrativas: boolean;
    expanded: boolean;
    onExpandChange: (expanded: boolean) => void;
}

export const NarrativesSection: React.FC<NarrativasSectionProps> = ({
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
                ) : narrativas && narrativas.salidas?.length > 0 ? (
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
