import React from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { designTokens } from '../../designTokens';

export const MetricRow: React.FC<{ label: string; value: string; highlight?: boolean }> = ({
    label,
    value,
    highlight = false,
}) => (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {label}
        </Typography>
        <Typography
            variant="body2"
            sx={{ fontWeight: highlight ? 700 : 600, color: highlight ? designTokens.palette.primary.main : 'text.primary' }}
        >
            {value}
        </Typography>
    </Box>
);
