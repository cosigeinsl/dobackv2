import React from 'react';
import Box from '@mui/material/Box';
import { BOARD_SIZE } from '../constants';

export const RoadOverlay: React.FC = () => (
    <>
        <Box sx={{ position: 'absolute', left: 92, top: 0, width: 74, height: BOARD_SIZE, bgcolor: 'rgba(51,65,85,0.88)' }} />
        <Box sx={{ position: 'absolute', left: 0, top: 182, width: BOARD_SIZE, height: 70, bgcolor: 'rgba(51,65,85,0.88)' }} />
        <Box
            sx={{
                position: 'absolute',
                left: 164,
                top: 182,
                width: 170,
                height: 70,
                bgcolor: 'rgba(51,65,85,0.88)',
                transform: 'rotate(-18deg)',
                transformOrigin: 'left center',
            }}
        />
        <Box sx={{ position: 'absolute', left: 124, top: 0, width: 4, height: BOARD_SIZE, bgcolor: 'rgba(255,255,255,0.92)' }} />
        <Box sx={{ position: 'absolute', left: 0, top: 214, width: BOARD_SIZE, height: 4, bgcolor: 'rgba(255,255,255,0.92)' }} />
    </>
);
