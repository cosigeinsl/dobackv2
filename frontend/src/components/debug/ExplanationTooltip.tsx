/**
 * 💡 ExplanationTooltip - Tooltip con explicaciones detalladas
 * 
 * Muestra explicaciones del "por qué" de cada métrica.
 * 
 * @version 1.0
 * @date 2025-12-09
 */

import HelpIcon from '@mui/icons-material/Help';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import React from 'react';

interface ExplanationTooltipProps {
    title: string;
    explanation: string | string[];
    placement?: 'top' | 'bottom' | 'left' | 'right';
}

export const ExplanationTooltip: React.FC<ExplanationTooltipProps> = ({
    title,
    explanation,
    placement = 'top'
}) => {
    const content = Array.isArray(explanation) ? explanation.join('\n') : explanation;

    return (
        <Tooltip
            title={
                <Box>
                    <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
                        {title}
                    </Typography>
                    {content.split('\n').map((line, idx) => (
                        <Typography key={idx} variant="body2" sx={{ mb: 0.5 }}>
                            {line}
                        </Typography>
                    ))}
                </Box>
            }
            placement={placement}
            arrow
        >
            <IconButton size="small" sx={{ p: 0.5 }}>
                <HelpIcon fontSize="small" color="action" />
            </IconButton>
        </Tooltip>
    );
};

