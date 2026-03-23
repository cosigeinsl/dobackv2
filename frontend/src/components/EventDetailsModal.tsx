import CloseIcon from '@mui/icons-material/Close';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import LocationIcon from '@mui/icons-material/LocationOn';
import ScheduleIcon from '@mui/icons-material/Schedule';
import WarningIcon from '@mui/icons-material/Warning';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Typography from '@mui/material/Typography';
import React, { useState } from 'react';
import { useGeocoding } from '../hooks/useGeocoding';
import { logger } from '../utils/logger';
import StabilityEventDetailModal from './StabilityEventDetailModal';

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Velocidad desde payload anidado (estabilidad / CAN). */
function readSpeedFromDetails(details: Record<string, unknown>): number | null {
    if ('velocity' in details && details.velocity !== undefined && details.velocity !== null) {
        const n = Number(details.velocity);
        if (Number.isFinite(n)) return n;
    }
    const can = details.can;
    if (isRecord(can) && can.vehicleSpeed !== undefined && can.vehicleSpeed !== null) {
        const n = Number(can.vehicleSpeed);
        if (Number.isFinite(n)) return n;
    }
    return null;
}

/** Índice de estabilidad desde payload anidado. */
function readSiFromDetails(details: Record<string, unknown>): number | null {
    if ('si' in details && details.si !== undefined && details.si !== null) {
        const n = Number(details.si);
        if (Number.isFinite(n)) return n;
    }
    const valores = details.valores;
    if (isRecord(valores) && valores.si !== undefined && valores.si !== null) {
        const n = Number(valores.si);
        if (Number.isFinite(n)) return n;
    }
    return null;
}

interface EventDetail {
    id: string;
    type: string;
    severity: string;
    timestamp: string;
    lat: number;
    lng: number;
    vehicleName?: string;
    vehicleId?: string;
    /** Payload API / estabilidad (estructura variable). */
    details?: Record<string, unknown>;
    /** UI: eventos agrupados en mapa (metadato temporal). */
    _groupedCount?: number;
    speed?: number;
    speedLimit?: number;
    speedExcess?: number;
    speedViolationType?: 'grave' | 'moderada' | 'leve' | null;
    hasSpeedViolation?: boolean;
    si?: number;
    roll?: number;
    ay?: number;
    gx?: number;
    gy?: number;
    gz?: number;
    ax?: number;
    az?: number;
    rotativoState?: number;
    category?: string;
    categoryDescription?: string;
    // ✅ NUEVOS CAMPOS: Dirección de giro y aceleraciones
    turn_direction?: 'derecha' | 'izquierda' | 'frontal' | 'recto';
    lateral_accel?: number;
    longitudinal_accel?: number;
    vertical_accel?: number;
    angular_velocity?: number;
}

interface EventDetailsModalProps {
    open: boolean;
    onClose: () => void;
    events: EventDetail[];
    location: string;
    coordinates: { lat: number; lng: number };
}

const EventDetailsModal: React.FC<EventDetailsModalProps> = ({
    open,
    onClose,
    events,
    location,
    coordinates
}) => {
    const [expandedSeverity, setExpandedSeverity] = useState<string | null>(null);
    const [selectedEventDetail, setSelectedEventDetail] = useState<EventDetail | null>(null);

    // ✅ CORRECCIÓN: Validar coordenadas antes de usar el hook
    const validLat = coordinates?.lat != null && !isNaN(Number(coordinates.lat)) ? Number(coordinates.lat) : null;
    const validLng = coordinates?.lng != null && !isNaN(Number(coordinates.lng)) ? Number(coordinates.lng) : null;

    const { address, loading: geocodingLoading } = useGeocoding(validLat, validLng, {
        fallbackToCoords: true,
        enabled: validLat != null && validLng != null
    });

    // Validar que events sea un array válido
    // eslint-disable-next-line react-hooks/exhaustive-deps -- validEvents derived from props; stable for useEffect
    const validEvents = Array.isArray(events) ? events : [];

    // 🔍 Debug: Ver qué datos estamos recibiendo
    React.useEffect(() => {
        if (open && validEvents.length > 0) {
            logger.info('📋 EventDetailsModal - Primeros 3 eventos:', validEvents.slice(0, 3));
        }
    }, [open, validEvents]);

    const getSeverityColor = (severity: string) => {
        if (!severity) return '#757575';
        const s = severity.toLowerCase();
        if (s === 'grave' || s === 'critical') return '#dc2626';
        if (s === 'moderada' || s === 'high') return '#ea580c';
        if (s === 'leve' || s === 'low') return '#ca8a04';
        return '#757575';
    };

    const getSeverityIcon = (severity: string) => {
        if (!severity) return '⚪';

        switch (severity.toLowerCase()) {
            case 'grave':
            case 'critical':
                return '🔴';
            // ✅ CORRECCIÓN P0: Estandarizar a 'moderada'
            case 'moderada':
            case 'high':
                return '🟠';
            case 'leve':
            case 'low':
                return '🟡';
            default:
                return '⚪';
        }
    };

    const getEventTypeText = (type: string) => {
        if (!type) return 'Evento Desconocido';

        switch (type) {
            case 'rollover_risk':
                return 'Riesgo de Vuelco';
            case 'rollover_imminent':
                return 'Vuelco Inminente';
            case 'dangerous_drift':
                return 'Deriva Peligrosa';
            case 'abrupt_maneuver':
                return 'Maniobra Brusca';
            case 'speed_violation':
                return 'Exceso de Velocidad';
            default:
                return type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
        }
    };

    const formatTimestamp = (timestamp: string) => {
        try {
            return new Date(timestamp).toLocaleString('es-ES', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
            });
        } catch {
            return timestamp;
        }
    };

    // ✅ CORRECCIÓN: Normalizar velocidad desde diferentes fuentes
    const getEventSpeed = (event: EventDetail): number | null => {
        // Intentar obtener velocidad desde diferentes fuentes
        let speed: number | null = null;

        // 1. Desde campo directo speed
        if (event.speed !== undefined && event.speed !== null) {
            speed = Number(event.speed);
        }

        // 2. Desde details.velocity (eventos de estabilidad) / CAN
        if ((speed === null || speed === 0) && event.details && isRecord(event.details)) {
            const fromDetails = readSpeedFromDetails(event.details);
            if (fromDetails !== null) {
                speed = fromDetails;
            }
        }

        // ✅ Validar que la velocidad sea válida (entre 0 y 200 km/h)
        if (speed !== null && (!Number.isFinite(speed) || speed < 0 || speed > 200)) {
            logger.warn('Velocidad inválida en evento', {
                eventId: event.id,
                speed,
                rawSpeed: event.speed,
                details: event.details
            });
            return null;
        }

        // ✅ Si la velocidad es muy baja (< 1 km/h), probablemente es un error
        if (speed !== null && speed < 1) {
            return null;
        }

        return speed;
    };

    // Agrupar eventos por severidad
    const eventsBySeverity = validEvents.filter(event => event && typeof event === 'object').reduce((acc, event) => {
        const severity = (event.severity || 'unknown').toLowerCase();
        if (!acc[severity]) {
            acc[severity] = [];
        }
        acc[severity].push(event);
        return acc;
    }, {} as Record<string, EventDetail[]>);

    // ✅ CORRECCIÓN P0: Estandarizar orden de severidad (eliminar duplicados)
    const severityOrder = ['grave', 'critical', 'moderada', 'high', 'leve', 'low'];

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="md"
            fullWidth
            disableScrollLock
            sx={{ zIndex: 1400 }}
            PaperProps={{
                sx: {
                    borderRadius: 2,
                    maxHeight: '85vh',
                    marginTop: '48px',
                    margin: '24px'
                }
            }}
        >
            <DialogTitle sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                pb: 1
            }}>
                <Box>
                    <Typography variant="h6" component="div">
                        📍 Detalle de Eventos
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                        {geocodingLoading ? 'Cargando dirección...' : (address || location)}
                    </Typography>
                </Box>
                <IconButton onClick={onClose} size="small">
                    <CloseIcon />
                </IconButton>
            </DialogTitle>

            <Divider />

            <DialogContent sx={{ pt: 2 }}>
                {/* Resumen */}
                <Box sx={{ mb: 3, p: 2, bgcolor: 'grey.50', borderRadius: 1 }}>
                    <Typography variant="h6" gutterBottom>
                        📊 Resumen del Punto
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                        <Chip
                            label={`${validEvents.length} eventos totales`}
                            color="primary"
                            variant="outlined"
                        />
                        <Chip
                            label={`${new Set(validEvents.map(e => e.vehicleName || e.vehicleId)).size} vehículos`}
                            color="secondary"
                            variant="outlined"
                        />
                        <Chip
                            label={validLat != null && validLng != null
                                ? `${validLat.toFixed(4)}, ${validLng.toFixed(4)}`
                                : 'Coordenadas no disponibles'}
                            color="default"
                            variant="outlined"
                            icon={<LocationIcon />}
                        />
                    </Box>
                </Box>

                {/* Eventos por severidad */}
                <Typography variant="h6" gutterBottom sx={{ mt: 3 }}>
                    🚨 Eventos por Severidad
                </Typography>

                {severityOrder.map(severity => {
                    const severityEvents = eventsBySeverity[severity];
                    if (!severityEvents || severityEvents.length === 0) return null;

                    const isExpanded = expandedSeverity === severity;
                    const severityText = severity.charAt(0).toUpperCase() + severity.slice(1);

                    return (
                        <Box key={severity} sx={{ mb: 2 }}>
                            <Button
                                onClick={() => setExpandedSeverity(isExpanded ? null : severity)}
                                sx={{
                                    width: '100%',
                                    justifyContent: 'space-between',
                                    p: 2,
                                    bgcolor: isExpanded ? 'grey.100' : 'transparent',
                                    borderRadius: 1,
                                    textTransform: 'none'
                                }}
                            >
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <Typography variant="h6">
                                        {getSeverityIcon(severity)} {severityText}
                                    </Typography>
                                    <Chip
                                        label={severityEvents.length}
                                        size="small"
                                        sx={{
                                            bgcolor: getSeverityColor(severity),
                                            color: 'white',
                                            fontWeight: 'bold'
                                        }}
                                    />
                                </Box>
                                {isExpanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                            </Button>

                            <Collapse in={isExpanded}>
                                <Box sx={{ mt: 1, ml: 2 }}>
                                    <List dense>
                                        {severityEvents.map((event, index) => (
                                            <ListItem
                                                key={event.id || index}
                                                sx={{
                                                    bgcolor: 'white',
                                                    borderRadius: 1,
                                                    mb: 1,
                                                    border: '1px solid',
                                                    borderColor: 'grey.200',
                                                    cursor: 'pointer',
                                                    '&:hover': {
                                                        bgcolor: 'grey.50',
                                                        borderColor: 'primary.main'
                                                    }
                                                }}
                                                onClick={() => setSelectedEventDetail(event)}
                                            >
                                                <ListItemIcon>
                                                    <WarningIcon sx={{ color: getSeverityColor(event.severity) }} />
                                                </ListItemIcon>
                                                <ListItemText
                                                    primary={
                                                        <Box>
                                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                                                <Typography variant="subtitle1" fontWeight="bold">
                                                                    {getEventTypeText(event.type)}
                                                                </Typography>
                                                                {/* ✅ Mostrar información de eventos agrupados temporalmente */}
                                                                {event._groupedCount != null && event._groupedCount > 1 && (
                                                                    <Chip
                                                                        label={`${event._groupedCount} eventos agrupados`}
                                                                        size="small"
                                                                        color="info"
                                                                        variant="filled"
                                                                        sx={{ fontSize: '0.7rem', height: '20px' }}
                                                                    />
                                                                )}
                                                            </Box>
                                                            <Box sx={{ display: 'flex', gap: 1, mt: 0.5, flexWrap: 'wrap' }}>
                                                                <Chip
                                                                    label={formatTimestamp(event.timestamp || '')}
                                                                    size="small"
                                                                    icon={<ScheduleIcon />}
                                                                    variant="outlined"
                                                                />
                                                                {event.vehicleName && (
                                                                    <Chip
                                                                        label={`🚒 ${event.vehicleName}`}
                                                                        size="small"
                                                                        variant="outlined"
                                                                    />
                                                                )}
                                                                {(() => {
                                                                    const speed = getEventSpeed(event);
                                                                    return speed !== null && speed > 0 ? (
                                                                        <Chip
                                                                            label={`${speed.toFixed(1)} km/h`}
                                                                            size="small"
                                                                            color="warning"
                                                                            variant="outlined"
                                                                        />
                                                                    ) : null;
                                                                })()}
                                                            </Box>
                                                        </Box>
                                                    }
                                                    secondary={
                                                        <Box sx={{ mt: 1 }}>
                                                            {(() => {
                                                                // ✅ CORRECCIÓN: Obtener SI desde diferentes fuentes
                                                                let si: number | null = null;
                                                                if (event.si !== undefined && event.si !== null) {
                                                                    si = Number(event.si);
                                                                } else if (event.details && isRecord(event.details)) {
                                                                    si = readSiFromDetails(event.details);
                                                                }

                                                                // ✅ SI está en formato 0-1, multiplicar por 100 para mostrar como porcentaje
                                                                if (si !== null && Number.isFinite(si)) {
                                                                    const siPercent = si > 1 ? si : si * 100;
                                                                    return (
                                                                        <Typography variant="body2" color="text.secondary">
                                                                            📊 Índice Estabilidad: {siPercent.toFixed(1)}%
                                                                        </Typography>
                                                                    );
                                                                }
                                                                return null;
                                                            })()}
                                                            {event.rotativoState !== undefined && event.rotativoState !== null && (
                                                                <Typography variant="body2" color="text.secondary">
                                                                    🚨 Rotativo: {
                                                                        event.rotativoState === 1 ? '🔴 Encendido' :
                                                                            event.rotativoState === 2 ? '🟢 Clave 2' :
                                                                                event.rotativoState === 5 ? '🟣 Clave 5' :
                                                                                    '⚪ Apagado'
                                                                    }
                                                                </Typography>
                                                            )}
                                                            {(() => {
                                                                const speed = getEventSpeed(event);
                                                                return speed !== null && speed > 0 ? (
                                                                    <Typography variant="body2" color="text.secondary">
                                                                        🚗 Velocidad: {speed.toFixed(1)} km/h
                                                                    </Typography>
                                                                ) : null;
                                                            })()}
                                                            {/* ✅ NUEVO: Dirección de giro */}
                                                            {event.turn_direction && event.turn_direction !== 'recto' && (
                                                                <Typography variant="body2" color="text.secondary">
                                                                    🔄 Giro: {
                                                                        event.turn_direction === 'izquierda' ? '⬅️ Izquierda' :
                                                                            event.turn_direction === 'derecha' ? '➡️ Derecha' :
                                                                                event.turn_direction === 'frontal' ? '⬆️ Frontal' :
                                                                                    '↕️ Recto'
                                                                    }
                                                                </Typography>
                                                            )}
                                                            {/* ✅ NUEVO: Aceleración lateral */}
                                                            {event.lateral_accel !== undefined && event.lateral_accel !== null && Math.abs(event.lateral_accel) > 0.1 && (
                                                                <Typography variant="body2" color="text.secondary">
                                                                    ↔️ Acel. Lateral: {event.lateral_accel.toFixed(2)} m/s²
                                                                </Typography>
                                                            )}
                                                            {/* ✅ NUEVO: Aceleración longitudinal */}
                                                            {event.longitudinal_accel !== undefined && event.longitudinal_accel !== null && Math.abs(event.longitudinal_accel) > 0.1 && (
                                                                <Typography variant="body2" color="text.secondary">
                                                                    ⬆️ Acel. Longitud.: {event.longitudinal_accel.toFixed(2)} m/s²
                                                                </Typography>
                                                            )}
                                                            {/* ✅ NUEVO: Aceleración vertical */}
                                                            {event.vertical_accel !== undefined && event.vertical_accel !== null && Math.abs(event.vertical_accel - 9.81) > 1 && (
                                                                <Typography variant="body2" color="text.secondary">
                                                                    ⬇️ Acel. Vertical: {event.vertical_accel.toFixed(2)} m/s²
                                                                </Typography>
                                                            )}
                                                            {/* ✅ NUEVO: Velocidad angular */}
                                                            {event.angular_velocity !== undefined && event.angular_velocity !== null && event.angular_velocity > 5 && (
                                                                <Typography variant="body2" color="text.secondary">
                                                                    🔄 Vel. Angular: {event.angular_velocity.toFixed(1)} °/s
                                                                </Typography>
                                                            )}
                                                        </Box>
                                                    }
                                                />
                                            </ListItem>
                                        ))}
                                    </List>
                                </Box>
                            </Collapse>
                        </Box>
                    );
                })}
            </DialogContent>

            <DialogActions sx={{ p: 2 }}>
                <Button onClick={onClose} variant="contained">
                    Cerrar
                </Button>
            </DialogActions>

            {/* Modal de detalle individual del evento */}
            <StabilityEventDetailModal
                open={selectedEventDetail !== null}
                onClose={() => setSelectedEventDetail(null)}
                event={selectedEventDetail}
            />
        </Dialog>
    );
};

export default EventDetailsModal;
