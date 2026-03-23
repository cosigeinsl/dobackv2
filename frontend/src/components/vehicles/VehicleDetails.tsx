import BuildIcon from '@mui/icons-material/Build';
import CarIcon from '@mui/icons-material/DirectionsCar';
import EventIcon from '@mui/icons-material/Event';
import FireIcon from '@mui/icons-material/LocalFireDepartment';
import SpeedIcon from '@mui/icons-material/Speed';
import TimelineIcon from '@mui/icons-material/Timeline';
import WarningIcon from '@mui/icons-material/Warning';
import WaterDropIcon from '@mui/icons-material/WaterDrop';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Grid from '@mui/material/Grid';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Typography from '@mui/material/Typography';
import { useQuery } from '@tanstack/react-query';
import React from 'react';
import { useParams } from 'react-router-dom';
import { useAppMode } from '../../contexts/AppModeContext';
import { t } from "../../i18n";
import { VehicleWithStats } from '../../types/vehicle';
import { getVehicleWithStats } from '../../services/vehicles';
import { formatDate } from '../../utils/date';
import { getVehicleDisplayName } from '../../utils/displayNames';

/** Fila mínima de evento en detalle vehículo (API puede enviar más campos). */
interface VehicleDetailEventRow {
  id: string;
  message?: string;
  timestamp?: string | Date;
  severity?: string;
}

/** Fila mínima de sesión de estabilidad en listado. */
interface VehicleStabilitySessionRow {
  id: string;
  date?: string | Date;
}

function parseVehicleDetailEvents(raw: unknown[] | undefined): VehicleDetailEventRow[] {
  if (!raw?.length) return [];
  return raw.filter((e): e is VehicleDetailEventRow => {
    if (!e || typeof e !== 'object') return false;
    const o = e as Record<string, unknown>;
    return typeof o.id === 'string';
  });
}

function parseVehicleStabilitySessions(raw: unknown[] | undefined): VehicleStabilitySessionRow[] {
  if (!raw?.length) return [];
  return raw.filter((e): e is VehicleStabilitySessionRow => {
    if (!e || typeof e !== 'object') return false;
    const o = e as Record<string, unknown>;
    return typeof o.id === 'string';
  });
}

const VehicleDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { anonymize } = useAppMode();
  const vehicleId = parseInt(id || '0', 10);

  const { data: vehicle, isLoading, error } = useQuery<VehicleWithStats>({
    queryKey: ['vehicle', vehicleId],
    queryFn: () => getVehicleWithStats(vehicleId),
    enabled: !!vehicleId,
  });

  if (isLoading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="200px">
        <CircularProgress />
      </Box>
    );
  }

  if (error || !vehicle) {
    return (
      <Alert severity="error" sx={{ mt: 2 }}>
        {t('error_al_cargar_los_detalles_del_vehiculo_por_favor_intente_nuevamente')}</Alert>
    );
  }

  const { stats } = vehicle;
  const eventRows = parseVehicleDetailEvents(vehicle.events);
  const sessionRows = parseVehicleStabilitySessions(vehicle.stabilitySessions);

  return (
    <Box>
      <Card sx={{ mb: 4 }}>
        <CardContent>
          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
              <Box display="flex" alignItems="center" mb={2}>
                <CarIcon sx={{ fontSize: 40, color: 'primary.main', mr: 2 }} />
                <Box>
                  <Typography variant="h5" component="div">
                    {getVehicleDisplayName(vehicle, anonymize)}
                  </Typography>
                  <Typography variant="body1" color="text.secondary">
                    {vehicle.brand} {vehicle.model}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {t('matricula_5')}{vehicle.plate || vehicle.licensePlate || vehicle.plateNumber || '—'}
                  </Typography>
                </Box>
              </Box>
              <Chip
                label={vehicle.status}
                color={
                  vehicle.status === 'ACTIVE'
                    ? 'success'
                    : vehicle.status === 'MAINTENANCE'
                      ? 'warning'
                      : 'default'
                }
                sx={{ mt: 1 }}
              />
            </Grid>
            <Grid item xs={12} md={6}>
              <Grid container spacing={2}>
                <Grid item xs={6}>
                  <Box textAlign="center">
                    <TimelineIcon sx={{ fontSize: 24, color: 'primary.main', mb: 1 }} />
                    <Typography variant="h6">{stats.totalSessions}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {t('sesiones_totales')}</Typography>
                  </Box>
                </Grid>
                <Grid item xs={6}>
                  <Box textAlign="center">
                    <WarningIcon sx={{ fontSize: 24, color: 'error.main', mb: 1 }} />
                    <Typography variant="h6">{stats.activeAlarms}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {t('alertas_activas_1')}</Typography>
                  </Box>
                </Grid>
                <Grid item xs={6}>
                  <Box textAlign="center">
                    <SpeedIcon sx={{ fontSize: 24, color: 'primary.main', mb: 1 }} />
                    <Typography variant="h6">
                      {stats.averageSpeed.toFixed(1)} {t('kmh_14')}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {t('velocidad_promedio_2')}</Typography>
                  </Box>
                </Grid>
                <Grid item xs={6}>
                  <Box textAlign="center">
                    <WaterDropIcon sx={{ fontSize: 24, color: 'primary.main', mb: 1 }} />
                    <Typography variant="h6">
                      {stats.waterPressure.toFixed(1)} {t('bar')}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {t('presion_de_agua')}</Typography>
                  </Box>
                </Grid>
                <Grid item xs={6}>
                  <Box textAlign="center">
                    <FireIcon sx={{ fontSize: 24, color: 'error.main', mb: 1 }} />
                    <Typography variant="h6">
                      {stats.foamConcentration.toFixed(1)}%
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {t('concentracion_espuma')}</Typography>
                  </Box>
                </Grid>
                <Grid item xs={6}>
                  <Box textAlign="center">
                    <BuildIcon sx={{ fontSize: 24, color: 'primary.main', mb: 1 }} />
                    <Typography variant="h6">
                      {stats.nextMaintenance ? formatDate(stats.nextMaintenance) : 'N/A'}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {t('proximo_mantenimiento_1')}</Typography>
                  </Box>
                </Grid>
              </Grid>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                {t('ultimos_eventos')}</Typography>
              <List>
                {eventRows.map((event) => (
                  <ListItem key={event.id}>
                    <ListItemIcon>
                      <EventIcon color={event.severity === 'HIGH' ? 'error' : 'warning'} />
                    </ListItemIcon>
                    <ListItemText
                      primary={event.message ?? '—'}
                      secondary={event.timestamp != null ? formatDate(event.timestamp) : '—'}
                    />
                  </ListItem>
                ))}
                {eventRows.length === 0 && (
                  <ListItem>
                    <ListItemText primary="No hay eventos registrados" />
                  </ListItem>
                )}
              </List>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                {t('ultimas_sesiones')}</Typography>
              <List>
                {sessionRows.map((session) => (
                  <ListItem key={session.id}>
                    <ListItemIcon>
                      <TimelineIcon color="primary" />
                    </ListItemIcon>
                    <ListItemText
                      primary={`Sesión de estabilidad`}
                      secondary={session.date != null ? formatDate(session.date) : '—'}
                    />
                  </ListItem>
                ))}
                {sessionRows.length === 0 && (
                  <ListItem>
                    <ListItemText primary="No hay sesiones registradas" />
                  </ListItem>
                )}
              </List>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default VehicleDetails; 