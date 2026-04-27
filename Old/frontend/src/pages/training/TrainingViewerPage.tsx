/**
 * TrainingViewerPage - Visor de sesiones dentro del módulo Training.
 * Usa TrainingSessionViewer con endpoints /api/training/* (sin TrainingAuthBridge).
 */
import React from 'react';
import Box from '@mui/material/Box';
import { TrainingSessionViewer } from './TrainingSessionViewer';

export const TrainingViewerPage: React.FC = () => {
    return (
        <Box
            className="training-viewer-area"
            sx={{
                flex: '0 0 auto',
                width: '100%',
                minWidth: '100%',
                maxWidth: 'none',
                overflow: 'visible',
                bgcolor: '#faf9f8',
                boxSizing: 'border-box',
            }}
        >
            <TrainingSessionViewer />
        </Box>
    );
};
