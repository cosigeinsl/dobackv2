import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import React from 'react';
import { SEVERITY_COLORS_STABILITY } from '../constants/severityColors';

/**
 * Leyenda del mapa: colores de severidad de eventos de estabilidad (grave, moderada, leve).
 * Mismos colores que popups, pastillas del ranking y marcadores.
 */
const MapLegend: React.FC = () => {
    const items: { color: string; label: string }[] = [
        { color: SEVERITY_COLORS_STABILITY.grave.main, label: 'Grave' },
        { color: SEVERITY_COLORS_STABILITY.moderada.main, label: 'Moderada' },
        { color: SEVERITY_COLORS_STABILITY.leve.main, label: 'Leve' },
    ];

    return (
        <Box
            sx={{
                position: 'absolute',
                bottom: 12,
                right: 12,
                bgcolor: 'background.paper',
                opacity: 0.8,
                border: '1px solid',
                borderColor: 'divider',
                boxShadow: 2,
                borderRadius: 1,
                p: 1,
                zIndex: 401,
                pointerEvents: 'none',
            }}
        >
            <Stack spacing={0.5}>
                {items.map((it) => (
                    <Stack key={it.color} direction="row" spacing={1} alignItems="center">
                        <Box sx={{ width: 12, height: 12, borderRadius: '50%', bgcolor: it.color, border: '1px solid #fff' }} />
                        <Typography variant="caption" sx={{ userSelect: 'none' }}>
                            {it.label}
                        </Typography>
                    </Stack>
                ))}
            </Stack>
        </Box>
    );
};

export default MapLegend; 