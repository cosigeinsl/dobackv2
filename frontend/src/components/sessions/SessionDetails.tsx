import SpeedIcon from '@mui/icons-material/Speed';
import TimelineIcon from '@mui/icons-material/Timeline';
import WarningIcon from '@mui/icons-material/Warning';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { useQuery } from '@tanstack/react-query';
import {
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Title,
  Tooltip,
} from 'chart.js';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import React from 'react';
import { Line } from 'react-chartjs-2';
import { useParams } from 'react-router-dom';
import { t } from "../../i18n";
import { getSessionDetails } from '../../services/sessions';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
);

const SessionDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const sessionId = id ?? '';

  const { data: session, isLoading, error } = useQuery({
    queryKey: ['session', sessionId],
    queryFn: () => getSessionDetails(sessionId),
    enabled: !!sessionId,
  });

  if (isLoading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="200px">
        <CircularProgress />
      </Box>
    );
  }

  if (error || !session) {
    return (
      <Alert severity="error" sx={{ mt: 2 }}>
        {t('error_al_cargar_los_detalles_de_la_sesion_por_favor_intente_nuevamente')}</Alert>
    );
  }

  const interpolated = (session as { interpolated_data?: Array<{ timestamp: string; roll?: number; pitch?: number; speed?: number }> }).interpolated_data ?? [];
  const eventsList = session.events ?? [];
  const chartData = {
    labels: interpolated.map((d: { timestamp: string }) =>
      format(new Date(d.timestamp), 'HH:mm:ss')
    ),
    datasets: [
      {
        label: 'Roll',
        data: interpolated.map((d: { roll?: number }) => d.roll ?? 0),
        borderColor: 'rgb(75, 192, 192)',
        tension: 0.1,
      },
      {
        label: 'Pitch',
        data: interpolated.map((d: { pitch?: number }) => d.pitch ?? 0),
        borderColor: 'rgb(255, 99, 132)',
        tension: 0.1,
      },
      {
        label: 'Velocidad',
        data: interpolated.map((d: { speed?: number }) => (d.speed ?? 0) * 3.6), // Convertir a km/h
        borderColor: 'rgb(54, 162, 235)',
        tension: 0.1,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    plugins: {
      legend: {
        position: 'top' as const,
      },
      title: {
        display: true,
        text: 'Datos de la Sesión',
      },
    },
    scales: {
      y: {
        beginAtZero: true,
      },
    },
  };

  return (
    <Box>
      <Card sx={{ mb: 4 }}>
        <CardContent>
          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
                <Typography variant="h5" gutterBottom>
                {t('sesion_21')}{session.sessionNumber ?? (session as { session_number?: number }).session_number ?? 0}
              </Typography>
              <Typography variant="body1" color="text.secondary" gutterBottom>
                {format(new Date((session as { session_timestamp?: string }).session_timestamp ?? session.startTime ?? session.startedAt ?? ''), 'PPp', { locale: es })}
              </Typography>
              <Box display="flex" gap={1} mt={2}>
                <Chip
                  icon={<TimelineIcon />}
                  label={`${Math.round(((session as { session_duration?: number }).session_duration ?? session.duration ?? 0) / 60)} min`}
                  variant="outlined"
                />
                <Chip
                  icon={<SpeedIcon />}
                  label={(session as { session_type?: string }).session_type ?? session.type ?? ''}
                  variant="outlined"
                />
                <Chip
                  icon={<WarningIcon />}
                  label={(session as { session_status?: string }).session_status ?? session.status ?? ''}
                  color={
                    ((session as { session_status?: string }).session_status ?? session.status) === 'completed'
                      ? 'success'
                      : ((session as { session_status?: string }).session_status ?? session.status) === 'in_progress'
                        ? 'warning'
                        : 'error'
                  }
                />
              </Box>
            </Grid>
            <Grid item xs={12} md={6}>
              <Box>
                <Typography variant="subtitle1" gutterBottom>
                  {t('resumen')}</Typography>
                <Grid container spacing={2}>
                  <Grid item xs={6}>
                    <Typography variant="body2" color="text.secondary">
                      {t('eventos_3')}</Typography>
                    <Typography variant="h6">
                      {(session.events ?? []).length}
                    </Typography>
                  </Grid>
                  <Grid item xs={6}>
                    <Typography variant="body2" color="text.secondary">
                      {t('puntos_de_datos')}</Typography>
                    <Typography variant="h6">
                      {interpolated.length}
                    </Typography>
                  </Grid>
                </Grid>
              </Box>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      <Typography variant="h6" gutterBottom>
        {t('graficos')}</Typography>
      <Divider sx={{ mb: 3 }} />
      <Card sx={{ mb: 4 }}>
        <CardContent>
          <Line data={chartData} options={chartOptions} />
        </CardContent>
      </Card>

      <Typography variant="h6" gutterBottom>
        {t('eventos_4')}</Typography>
      <Divider sx={{ mb: 3 }} />
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>{t('timestamp_1')}</TableCell>
              <TableCell>{t('tipo_23')}</TableCell>
              <TableCell>{t('severidad_2')}</TableCell>
              <TableCell>{t('descripcion_3')}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {eventsList.map((event: { id?: string; timestamp: string; event_type?: string; severity?: string; description?: string }) => (
              <TableRow key={event.id ?? event.timestamp}>
                <TableCell>
                  {format(new Date(event.timestamp), 'PPp', { locale: es })}
                </TableCell>
                <TableCell>{event.event_type}</TableCell>
                <TableCell>
                  <Chip
                    label={event.severity}
                    color={
                      event.severity === 'critical'
                        ? 'error'
                        : event.severity === 'warning'
                          ? 'warning'
                          : 'info'
                    }
                    size="small"
                  />
                </TableCell>
                <TableCell>{event.description}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};

export default SessionDetails; 