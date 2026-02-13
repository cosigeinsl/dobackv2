/**
 * ViewModeRoute - Protege rutas según viewMode de la organización.
 * Si la ruta no está permitida, muestra mensaje en lugar del contenido.
 */
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import React from 'react';
import { useLocation } from 'react-router-dom';
import { useAppMode } from '../contexts/AppModeContext';

export const ViewModeRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { hasViewModeModule } = useAppMode();
  const location = useLocation();
  const path = location.pathname;

  if (!hasViewModeModule(path)) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Typography variant="h6" color="text.secondary" gutterBottom>
          Módulo no disponible
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Este módulo no está incluido en el modo de vista actual de la organización.
        </Typography>
      </Box>
    );
  }
  return <>{children}</>;
};
