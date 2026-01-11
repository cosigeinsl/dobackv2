/**
 * 📢 ScreenReaderAnnouncer - Anunciador para lectores de pantalla
 * 
 * Anuncia cambios importantes en el timeline para usuarios con screen readers
 * Mejora la accesibilidad (WCAG 2.1 AA)
 * 
 * @version 1.0
 * @date 2026-01-08
 */

import React from 'react';
import { Box } from '@mui/material';

interface ScreenReaderAnnouncerProps {
    currentSpeed?: number | null;
    currentEvent?: string | null;
    currentSegment?: string | null;
    isPlaying?: boolean;
}

export const ScreenReaderAnnouncer: React.FC<ScreenReaderAnnouncerProps> = ({
    currentSpeed,
    currentEvent,
    currentSegment,
    isPlaying
}) => {
    // Generar mensaje descriptivo
    const message = React.useMemo(() => {
        const parts: string[] = [];
        
        if (isPlaying !== undefined) {
            parts.push(isPlaying ? 'Reproduciendo' : 'Pausado');
        }
        
        if (currentSpeed !== null && currentSpeed !== undefined) {
            parts.push(`Velocidad: ${currentSpeed} kilómetros por hora`);
        }
        
        if (currentSegment) {
            parts.push(`Segmento: ${currentSegment}`);
        }
        
        if (currentEvent) {
            parts.push(`Evento activo: ${currentEvent}`);
        }
        
        return parts.join('. ');
    }, [currentSpeed, currentEvent, currentSegment, isPlaying]);

    return (
        <Box
            component="div"
            role="status"
            aria-live="polite"
            aria-atomic="true"
            sx={{
                position: 'absolute',
                left: '-10000px',
                width: '1px',
                height: '1px',
                overflow: 'hidden'
            }}
        >
            {message}
        </Box>
    );
};
