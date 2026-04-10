/**
 * Small reusable micro-components for the Ingestion Status Dashboard.
 */

import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Step from '@mui/material/Step';
import StepLabel from '@mui/material/StepLabel';
import Stepper from '@mui/material/Stepper';
import Typography from '@mui/material/Typography';
import React from 'react';
import { PhaseTimings, ProcessingStatus } from '../../api/processingTracking';
import { PHASE_LABELS, PIPELINE_PHASES } from './ingestionTypes';
import { formatDuration, formatNumber, getPhaseIndex } from './ingestionUtils';

export const StatCard: React.FC<{
    label: string; value: string | number; color?: string; subText?: string;
}> = ({ label, value, color, subText }) => (
    <Paper variant="outlined" sx={{ p: 2.5, height: '100%' }}>
        <Typography variant="caption" color="text.secondary" fontWeight={500}>{label}</Typography>
        <Typography variant="h4" fontWeight="bold" sx={{ color: color || 'text.primary' }}>{value}</Typography>
        {subText && <Typography variant="caption" color="text.secondary">{subText}</Typography>}
    </Paper>
);

export const PipelineStepper: React.FC<{ step?: string; status: ProcessingStatus; timings?: PhaseTimings }> = ({ step, status, timings }) => {
    const activeIdx = getPhaseIndex(step);
    const isFailed = status === 'FAILED';

    return (
        <Stepper activeStep={isFailed ? activeIdx : activeIdx + 1} alternativeLabel sx={{ py: 1 }}>
            {PIPELINE_PHASES.map((phase, idx) => {
                const timing = timings?.[phase];
                return (
                    <Step key={phase} completed={!isFailed && idx <= activeIdx}>
                        <StepLabel
                            error={isFailed && idx === activeIdx}
                            optional={timing != null && timing > 0 ? (
                                <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.65rem' }}>
                                    {formatDuration(timing)}
                                </Typography>
                            ) : undefined}
                            sx={{ '& .MuiStepLabel-label': { fontSize: '0.7rem', mt: 0.5 } }}
                        >
                            {PHASE_LABELS[phase] || phase}
                        </StepLabel>
                    </Step>
                );
            })}
        </Stepper>
    );
};

export const MetricBox: React.FC<{ label: string; value: string | number; color?: string }> = ({ label, value, color }) => (
    <Box sx={{ p: 1, bgcolor: 'action.hover', borderRadius: 1 }}>
        <Typography variant="caption" color="text.secondary" display="block">{label}</Typography>
        <Typography variant="body2" fontWeight={600} sx={{ color: color || 'text.primary' }}>
            {typeof value === 'number' ? formatNumber(value) : value}
        </Typography>
    </Box>
);
