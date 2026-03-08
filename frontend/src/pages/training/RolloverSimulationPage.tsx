/**
 * RolloverSimulationPage — Simulador de vuelco para formación.
 * Placeholder: implementación completa pendiente.
 */
import React from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { useNavigate } from 'react-router-dom';
import { designTokens } from './designTokens';

interface RolloverSimulationPageProps {
  backTo?: string;
  hideBack?: boolean;
}

export const RolloverSimulationPage: React.FC<RolloverSimulationPageProps> = ({
  backTo = '/',
  hideBack = false,
}) => {
  const navigate = useNavigate();

  return (
    <Box
      sx={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
        p: 3,
        bgcolor: designTokens.pageBg,
      }}
    >
      <Typography variant="h5" color="text.primary">
        Simulador de vuelco
      </Typography>
      <Typography variant="body2" color="text.secondary">
        Próximamente. Módulo de formación en desarrollo.
      </Typography>
      {!hideBack && (
        <Button
          variant="contained"
          onClick={() => navigate(backTo)}
          sx={{ mt: 2 }}
        >
          Volver
        </Button>
      )}
    </Box>
  );
};

export default RolloverSimulationPage;
