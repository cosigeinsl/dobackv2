/**
 * VisorFormacionPage - Página del visor operativo para formación
 * 
 * Renderiza SessionsAndRoutesView con su propio GlobalFiltersBar integrado.
 * El filtrado se maneja completamente dentro de SessionsAndRoutesView.
 * 
 * @version 4.0
 * @date 2026-01-12
 */

import React from 'react';
import { Box } from '@mui/material';
import { SessionsAndRoutesView } from '../../components/sessions/SessionsAndRoutesView';

export const VisorFormacionPage: React.FC = () => {
    return (
        <Box sx={{ 
            minHeight: '100%',
            width: '100%',
            m: 0,
            p: 0,
            bgcolor: 'background.default'
        }}>
            <SessionsAndRoutesView />
        </Box>
    );
};

export default VisorFormacionPage;
