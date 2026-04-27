import ViewIcon from '@mui/icons-material/Visibility';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tooltip from '@mui/material/Tooltip';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { t } from "../../i18n";
import { getVehicleSessions } from '../../services/sessions';

interface SessionListProps {
  vehicleId: string;
}

const statusColors = {
  completed: 'success',
  in_progress: 'warning',
  error: 'error',
} as const;

const SessionList: React.FC<SessionListProps> = ({ vehicleId }) => {
  const navigate = useNavigate();

  const { data: sessions, isLoading, error } = useQuery({
    queryKey: ['sessions', vehicleId],
    queryFn: () => getVehicleSessions(vehicleId),
  });

  const handleViewSession = (sessionId: string) => {
    navigate(`/sessions/${sessionId}`);
  };

  if (isLoading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="200px">
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Alert severity="error" sx={{ mt: 2 }}>
        {t('error_al_cargar_las_sesiones_por_favor_intente_nuevamente')}</Alert>
    );
  }

  if (!sessions?.length) {
    return (
      <Alert severity="info" sx={{ mt: 2 }}>
        {t('no_hay_sesiones_disponibles_para_este_vehiculo')}</Alert>
    );
  }

  return (
    <TableContainer component={Paper}>
      <Table>
        <TableHead>
          <TableRow>
            <TableCell>{t('numero')}</TableCell>
            <TableCell>{t('fecha_10')}</TableCell>
            <TableCell>{t('duracion_5')}</TableCell>
            <TableCell>{t('tipo_24')}</TableCell>
            <TableCell>{t('estado_21')}</TableCell>
            <TableCell align="right">{t('acciones_15')}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {sessions.map((session) => {
            const sn = session as { session_number?: number; session_timestamp?: string; session_duration?: number; session_type?: string; session_status?: string };
            const num = session.sessionNumber ?? sn.session_number ?? 0;
            const ts = session.startTime ?? session.startedAt ?? sn.session_timestamp ?? '';
            const dur = session.duration ?? sn.session_duration ?? 0;
            const typ = session.type ?? sn.session_type ?? '';
            const st = session.status ?? sn.session_status ?? '';
            return (
            <TableRow key={session.id}>
              <TableCell>{num}</TableCell>
              <TableCell>
                {format(new Date(ts), 'PPp', { locale: es })}
              </TableCell>
              <TableCell>
                {Math.round(dur / 60)} {t('min_25')}</TableCell>
              <TableCell>{typ}</TableCell>
              <TableCell>
                <Chip
                  label={st}
                  color={statusColors[st as keyof typeof statusColors] || 'default'}
                  size="small"
                />
              </TableCell>
              <TableCell align="right">
                <Tooltip title="Ver detalles">
                  <IconButton
                    size="small"
                    onClick={() => handleViewSession(session.id)}
                  >
                    <ViewIcon />
                  </IconButton>
                </Tooltip>
              </TableCell>
            </TableRow>
          ); })}
        </TableBody>
      </Table>
    </TableContainer>
  );
};

export default SessionList; 