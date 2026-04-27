/**
 * NarrativeSection — Acordeón de reporte narrativo del día
 * Extraído de SessionsAndRoutesView.tsx
 */

import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Typography from '@mui/material/Typography';
import React from 'react';
import { NarrativeViewer } from '../../debug/NarrativeViewer';
import type { NarrativasMetrics } from '../../../types/debug';
import { logger } from '../../../utils/logger';

interface NarrativeSectionProps {
    narrativas: NarrativasMetrics | null;
    loading: boolean;
    error: boolean;
    expanded: boolean;
    onExpandChange: (expanded: boolean) => void;
    onSnackbar: (message: string, severity: 'info' | 'success' | 'error' | 'warning') => void;
    visible: boolean;
}

export const NarrativeSection: React.FC<NarrativeSectionProps> = ({
    narrativas,
    loading,
    error,
    expanded,
    onExpandChange,
    onSnackbar,
    visible,
}) => {
    if (!visible) return null;

    return (
        <Box sx={{ mx: 1, my: 1 }} data-tour="formacion-narrativas">
            <Accordion
                expanded={expanded}
                onChange={(_, isExpanded) => onExpandChange(isExpanded)}
                sx={{ border: '1px solid', borderColor: 'divider', boxShadow: 1 }}
            >
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Typography variant="subtitle1" fontWeight={600}>
                            Reporte Narrativo del Día
                        </Typography>
                        {loading && <CircularProgress size={16} thickness={5} />}
                        {narrativas && (
                            <Chip
                                label={`${narrativas.totalSalidas} salidas, ${narrativas.totalIntervenciones} intervenciones`}
                                size="small"
                                color="primary"
                                variant="outlined"
                            />
                        )}
                    </Box>
                </AccordionSummary>
                <AccordionDetails sx={{ overflow: 'visible', display: 'block' }}>
                    <NarrativeViewer
                        narrativas={narrativas}
                        isLoading={loading}
                        error={error ? new Error('Error al cargar narrativas') : null}
                        onSegmentClick={(anchorIdx, timestamp) => {
                            if (process.env.NODE_ENV === 'development') {
                                logger.info('Click en segmento narrativo', { anchorIdx, timestamp });
                            }
                            if (anchorIdx !== undefined) {
                                const el = document.querySelector('[data-timeline-player]');
                                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                onSnackbar(`Navegando a ${timestamp || 'punto seleccionado'}`, 'info');
                            }
                        }}
                    />
                </AccordionDetails>
            </Accordion>
        </Box>
    );
};
