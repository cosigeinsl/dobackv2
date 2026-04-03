/**
 * StabilityChartsSection — Acordeón de gráficas avanzadas de estabilidad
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
import { StabilityChartsPanel } from '../../stability/StabilityChartsPanel';
import type { StabilityDataPoint } from '../../../types/stability';

interface StabilityChartsSectionProps {
    data: StabilityDataPoint[];
    loading: boolean;
    fullData: boolean;
    expanded: boolean;
    onExpandChange: (expanded: boolean) => void;
    visible: boolean;
}

export const StabilityChartsSection: React.FC<StabilityChartsSectionProps> = ({
    data,
    loading,
    fullData,
    expanded,
    onExpandChange,
    visible,
}) => {
    if (!visible) return null;

    return (
        <Box sx={{ mx: 1, my: 1 }} data-tour="formacion-graficas">
            <Accordion
                expanded={expanded}
                onChange={(_, isExpanded) => onExpandChange(isExpanded)}
                sx={{ border: '1px solid', borderColor: 'divider', boxShadow: 1 }}
            >
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Typography variant="subtitle1" fontWeight={600}>
                            Gráficas Avanzadas de Estabilidad
                        </Typography>
                        {loading ? (
                            <CircularProgress size={16} thickness={5} />
                        ) : (
                            <Chip
                                label={`${data.length} puntos${fullData ? ' (completos)' : ' (limitados)'}`}
                                size="small"
                                color={fullData ? 'success' : 'default'}
                                variant="outlined"
                            />
                        )}
                    </Box>
                </AccordionSummary>
                <AccordionDetails sx={{ overflow: 'visible', display: 'block' }}>
                    {loading ? (
                        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', p: 4, gap: 2 }}>
                            <CircularProgress />
                            <Typography variant="body2" color="text.secondary">
                                Preparando gráficas de estabilidad
                            </Typography>
                        </Box>
                    ) : data.length > 0 ? (
                        <React.Suspense fallback={
                            <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
                                <CircularProgress />
                            </Box>
                        }>
                            <StabilityChartsPanel data={data} height={400} />
                        </React.Suspense>
                    ) : (
                        <Box sx={{ p: 3, textAlign: 'center' }}>
                            <Typography variant="body1" color="text.secondary">
                                No hay datos de estabilidad disponibles para esta sesión
                            </Typography>
                        </Box>
                    )}
                </AccordionDetails>
            </Accordion>
        </Box>
    );
};
