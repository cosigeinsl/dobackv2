/**
 * Sección del Timeline Operativo
 * Componente modularizado extraído de SessionsAndRoutesView
 * Maneja el reproductor temporal y sus controles
 */

import { Alert, Box, CircularProgress, Typography } from '@mui/material';
import React, { useRef } from 'react';
import { OperationalTimelinePlayer, OperationalTimelinePlayerRef } from '../debug/OperationalTimelinePlayer';
import { logger } from '../../utils/logger';

interface TimelineSectionProps {
    timelineData: any;
    loadingTimeline: boolean;
    onInstantClick?: (anchorIdx: number) => void;
}

export const TimelineSection: React.FC<TimelineSectionProps> = ({
    timelineData,
    loadingTimeline,
    onInstantClick
}) => {
    const timelinePlayerRef = useRef<OperationalTimelinePlayerRef>(null);

    if (loadingTimeline) {
        return (
            <Box className="flex items-center justify-center p-8">
                <CircularProgress size={24} />
                <Typography variant="body2" className="ml-3 text-slate-600">
                    Cargando timeline operativo...
                </Typography>
            </Box>
        );
    }

    if (!timelineData || !timelineData.timeline || timelineData.timeline.length === 0) {
        return (
            <Alert severity="info" sx={{ mb: 2 }}>
                <Typography variant="body2">
                    No hay datos de timeline disponibles para este día.
                    Selecciona un vehículo y una fecha específica para ver el reproductor.
                </Typography>
            </Alert>
        );
    }

    const {
        timeline,
        siSeries,
        maxGapMsUsed,
        officialMetrics,
        segments,
        stabilityEvents,
        speedViolations,
        geofenceEvents,
        geofences,
        ruta
    } = timelineData;

    // Validaciones
    if (!Array.isArray(timeline) || timeline.length === 0) {
        return (
            <Alert severity="warning">
                Timeline vacío o inválido
            </Alert>
        );
    }

    if (!Array.isArray(segments)) {
        logger.warn('Segmentos no son un array válido', { segments });
    }

    if (!ruta || !ruta.puntos || !Array.isArray(ruta.puntos) || ruta.puntos.length === 0) {
        return (
            <Alert severity="warning">
                No hay datos de ruta disponibles
            </Alert>
        );
    }

    return (
        <Box sx={{ width: '100%', height: '100%' }}>
            <OperationalTimelinePlayer
                ref={timelinePlayerRef}
                timeline={timeline}
                siSeries={siSeries || []}
                maxGapMsUsed={maxGapMsUsed}
                officialMetrics={officialMetrics}
                segments={segments || []}
                stabilityEvents={stabilityEvents || []}
                speedViolations={speedViolations || []}
                geofenceEvents={geofenceEvents || []}
                geofences={geofences || []}
                ruta={ruta}
                onInstantClick={onInstantClick}
            />
        </Box>
    );
};
