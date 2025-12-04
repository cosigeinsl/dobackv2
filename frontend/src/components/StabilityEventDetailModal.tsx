import {
    Close as CloseIcon,
    LocationOn as LocationIcon,
    Schedule as ScheduleIcon,
    Warning as WarningIcon,
    Speed as SpeedIcon,
    DirectionsCar as CarIcon
} from '@mui/icons-material';
import {
    Box,
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Divider,
    Grid,
    IconButton,
    Typography
} from '@mui/material';
import React from 'react';
import { useGeocoding } from '../hooks/useGeocoding';
import { logger } from '../utils/logger';

interface StabilityEventDetail {
    id: string;
    type: string;
    severity: string;
    timestamp: string;
    lat: number;
    lng: number;
    vehicleName?: string;
    vehicleId?: string;
    details?: any;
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
}

interface StabilityEventDetailModalProps {
    open: boolean;
    onClose: () => void;
    event: StabilityEventDetail | null;
}

const StabilityEventDetailModal: React.FC<StabilityEventDetailModalProps> = ({
    open,
    onClose,
    event
}) => {
    const { address, loading: geocodingLoading } = useGeocoding(
        event?.lat || 0,
        event?.lng || 0,
        { fallbackToCoords: true }
    );

    if (!event) return null;

    // ✅ Obtener velocidad desde diferentes fuentes
    const getEventSpeed = (): number | null => {
        let speed: number | null = null;
        if (event.speed !== undefined && event.speed !== null) {
            speed = Number(event.speed);
        }
        if ((speed === null || speed === 0) && event.details) {
            const details = event.details as any;
            if (details.velocity !== undefined && details.velocity !== null) {
                speed = Number(details.velocity);
            }
            if ((speed === null || speed === 0) && details.can?.vehicleSpeed !== undefined && details.can?.vehicleSpeed !== null) {
                speed = Number(details.can.vehicleSpeed);
            }
        }
        if (speed !== null && speed < 100) {
            speed = speed * 3.6; // Convertir m/s a km/h
        }
        if (speed !== null && (!Number.isFinite(speed) || speed < 0 || speed > 200)) {
            return null;
        }
        return speed;
    };

    // ✅ Obtener SI desde diferentes fuentes
    const getEventSI = (): number | null => {
        let si: number | null = null;
        if (event.si !== undefined && event.si !== null) {
            si = Number(event.si);
        } else if (event.details) {
            const details = event.details as any;
            if (details.si !== undefined && details.si !== null) {
                si = Number(details.si);
            } else if (details.valores?.si !== undefined && details.valores?.si !== null) {
                si = Number(details.valores.si);
            }
        }
        if (si !== null && !Number.isFinite(si)) {
            return null;
        }
        return si;
    };

    // ✅ Obtener otros valores desde details
    const getDetailValue = (key: string): number | null => {
        if (event.details) {
            const details = event.details as any;
            const value = details[key] || details.valores?.[key];
            if (value !== undefined && value !== null) {
                const num = Number(value);
                if (Number.isFinite(num)) return num;
            }
        }
        return null;
    };

    const speed = getEventSpeed();
    const si = getEventSI();
    const roll = event.roll ?? getDetailValue('roll');
    const ay = event.ay ?? getDetailValue('ay');
    const gx = event.gx ?? getDetailValue('gx');
    const gy = event.gy ?? getDetailValue('gy');
    const gz = event.gz ?? getDetailValue('gz');
    const ax = event.ax ?? getDetailValue('ax');
    const az = event.az ?? getDetailValue('az');

    const getSeverityColor = (severity: string): string => {
        switch (severity?.toLowerCase()) {
            case 'grave':
            case 'critical':
                return '#d32f2f';
            case 'moderada':
            case 'high':
                return '#f57c00';
            case 'leve':
            case 'low':
                return '#fbc02d';
            default:
                return '#757575';
        }
    };

    const getSeverityIcon = (severity: string): string => {
        switch (severity?.toLowerCase()) {
            case 'grave':
            case 'critical':
                return '🔴';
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

    const getEventTypeText = (type: string): string => {
        if (!type) return 'Evento Desconocido';
        const typeMap: Record<string, string> = {
            'rollover_risk': 'Riesgo de Vuelco',
            'rollover_imminent': 'Vuelco Inminente',
            'dangerous_drift': 'Deriva Peligrosa',
            'abrupt_maneuver': 'Maniobra Brusca',
            'speed_violation': 'Exceso de Velocidad',
            'inestabilidad': 'Inestabilidad'
        };
        return typeMap[type] || type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    };

    const formatTimestamp = (timestamp: string): string => {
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

    const severityColor = getSeverityColor(event.severity);
    const severityIcon = getSeverityIcon(event.severity);
    const siPercent = si !== null ? (si > 1 ? si : si * 100) : null;

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="md"
            fullWidth
            PaperProps={{
                sx: {
                    borderRadius: 2,
                    maxHeight: '90vh'
                }
            }}
        >
            <DialogTitle sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                pb: 1,
                background: `linear-gradient(135deg, ${severityColor}, ${severityColor}dd)`,
                color: 'white'
            }}>
                <Box>
                    <Typography variant="h6" component="div" sx={{ color: 'white' }}>
                        {severityIcon} Detalle del Evento de Estabilidad
                    </Typography>
                    <Typography variant="body2" sx={{ mt: 0.5, color: 'rgba(255,255,255,0.9)' }}>
                        {geocodingLoading ? 'Cargando dirección...' : (address || `${event.lat?.toFixed(4)}, ${event.lng?.toFixed(4)}`)}
                    </Typography>
                </Box>
                <IconButton onClick={onClose} size="small" sx={{ color: 'white' }}>
                    <CloseIcon />
                </IconButton>
            </DialogTitle>

            <Divider />

            <DialogContent sx={{ pt: 2 }}>
                {/* Información básica */}
                <Box sx={{ mb: 3 }}>
                    <Typography variant="h6" gutterBottom>
                        📋 Información General
                    </Typography>
                    <Grid container spacing={2}>
                        <Grid item xs={6}>
                            <Typography variant="body2" color="text.secondary">
                                Tipo de Evento
                            </Typography>
                            <Typography variant="body1" fontWeight="bold">
                                {getEventTypeText(event.type)}
                            </Typography>
                        </Grid>
                        <Grid item xs={6}>
                            <Typography variant="body2" color="text.secondary">
                                Severidad
                            </Typography>
                            <Chip
                                label={event.severity?.toUpperCase() || 'DESCONOCIDA'}
                                size="small"
                                sx={{
                                    bgcolor: severityColor,
                                    color: 'white',
                                    fontWeight: 'bold'
                                }}
                            />
                        </Grid>
                        <Grid item xs={6}>
                            <Typography variant="body2" color="text.secondary">
                                Fecha/Hora
                            </Typography>
                            <Typography variant="body1">
                                {formatTimestamp(event.timestamp)}
                            </Typography>
                        </Grid>
                        <Grid item xs={6}>
                            <Typography variant="body2" color="text.secondary">
                                Vehículo
                            </Typography>
                            <Typography variant="body1" fontWeight="bold">
                                {event.vehicleName || event.vehicleId || 'Desconocido'}
                            </Typography>
                        </Grid>
                    </Grid>
                </Box>

                <Divider sx={{ my: 2 }} />

                {/* Velocidad y violación */}
                {speed !== null && speed > 0 && (
                    <Box sx={{ mb: 3 }}>
                        <Typography variant="h6" gutterBottom>
                            🚗 Información de Velocidad
                        </Typography>
                        <Grid container spacing={2}>
                            <Grid item xs={4}>
                                <Box sx={{
                                    p: 2,
                                    borderRadius: 2,
                                    bgcolor: '#ffebee',
                                    border: '2px solid #f44336',
                                    textAlign: 'center'
                                }}>
                                    <Typography variant="caption" color="text.secondary">
                                        VELOCIDAD
                                    </Typography>
                                    <Typography variant="h6" fontWeight="bold" color="error">
                                        {speed.toFixed(1)} km/h
                                    </Typography>
                                </Box>
                            </Grid>
                            {event.speedLimit && event.speedLimit > 0 && (
                                <>
                                    <Grid item xs={4}>
                                        <Box sx={{
                                            p: 2,
                                            borderRadius: 2,
                                            bgcolor: '#f5f5f5',
                                            border: '2px solid #e0e0e0',
                                            textAlign: 'center'
                                        }}>
                                            <Typography variant="caption" color="text.secondary">
                                                LÍMITE
                                            </Typography>
                                            <Typography variant="h6" fontWeight="bold">
                                                {event.speedLimit} km/h
                                            </Typography>
                                        </Box>
                                    </Grid>
                                    {event.speedExcess && event.speedExcess > 0 && (
                                        <Grid item xs={4}>
                                            <Box sx={{
                                                p: 2,
                                                borderRadius: 2,
                                                bgcolor: '#fff3e0',
                                                border: '2px solid #ff9800',
                                                textAlign: 'center'
                                            }}>
                                                <Typography variant="caption" color="text.secondary">
                                                    EXCESO
                                                </Typography>
                                                <Typography variant="h6" fontWeight="bold" color="warning.main">
                                                    +{event.speedExcess.toFixed(1)} km/h
                                                </Typography>
                                                {event.speedViolationType && (
                                                    <Chip
                                                        label={event.speedViolationType.toUpperCase()}
                                                        size="small"
                                                        sx={{ mt: 0.5 }}
                                                        color={event.speedViolationType === 'grave' ? 'error' : event.speedViolationType === 'moderada' ? 'warning' : 'default'}
                                                    />
                                                )}
                                            </Box>
                                        </Grid>
                                    )}
                                </>
                            )}
                        </Grid>
                    </Box>
                )}

                {/* Índice de Estabilidad */}
                {siPercent !== null && (
                    <Box sx={{ mb: 3 }}>
                        <Typography variant="h6" gutterBottom>
                            📊 Índice de Estabilidad (SI)
                        </Typography>
                        <Box sx={{
                            p: 3,
                            borderRadius: 2,
                            bgcolor: siPercent < 30 ? '#ffebee' : siPercent < 50 ? '#fff3e0' : '#e8f5e9',
                            border: `2px solid ${siPercent < 30 ? '#f44336' : siPercent < 50 ? '#ff9800' : '#4caf50'}`,
                            textAlign: 'center'
                        }}>
                            <Typography variant="h4" fontWeight="bold" color={siPercent < 30 ? 'error.main' : siPercent < 50 ? 'warning.main' : 'success.main'}>
                                {siPercent.toFixed(1)}%
                            </Typography>
                            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                                {siPercent < 30 ? '🔴 Riesgo Crítico' : siPercent < 50 ? '🟠 Riesgo Moderado' : '🟢 Estabilidad Aceptable'}
                            </Typography>
                        </Box>
                    </Box>
                )}

                {/* Datos de estabilidad */}
                <Box sx={{ mb: 3 }}>
                    <Typography variant="h6" gutterBottom>
                        📐 Datos de Estabilidad
                    </Typography>
                    <Grid container spacing={2}>
                        {roll !== null && (
                            <Grid item xs={6} md={3}>
                                <Box sx={{ p: 1.5, borderRadius: 1, bgcolor: 'grey.100', textAlign: 'center' }}>
                                    <Typography variant="caption" color="text.secondary">Roll</Typography>
                                    <Typography variant="body1" fontWeight="bold">{roll.toFixed(2)}°</Typography>
                                </Box>
                            </Grid>
                        )}
                        {ay !== null && (
                            <Grid item xs={6} md={3}>
                                <Box sx={{ p: 1.5, borderRadius: 1, bgcolor: 'grey.100', textAlign: 'center' }}>
                                    <Typography variant="caption" color="text.secondary">Acel. Lateral (Ay)</Typography>
                                    <Typography variant="body1" fontWeight="bold">{ay.toFixed(2)} m/s²</Typography>
                                </Box>
                            </Grid>
                        )}
                        {gx !== null && (
                            <Grid item xs={6} md={3}>
                                <Box sx={{ p: 1.5, borderRadius: 1, bgcolor: 'grey.100', textAlign: 'center' }}>
                                    <Typography variant="caption" color="text.secondary">Giro X (Gx)</Typography>
                                    <Typography variant="body1" fontWeight="bold">{gx.toFixed(2)}</Typography>
                                </Box>
                            </Grid>
                        )}
                        {gy !== null && (
                            <Grid item xs={6} md={3}>
                                <Box sx={{ p: 1.5, borderRadius: 1, bgcolor: 'grey.100', textAlign: 'center' }}>
                                    <Typography variant="caption" color="text.secondary">Giro Y (Gy)</Typography>
                                    <Typography variant="body1" fontWeight="bold">{gy.toFixed(2)}</Typography>
                                </Box>
                            </Grid>
                        )}
                        {gz !== null && (
                            <Grid item xs={6} md={3}>
                                <Box sx={{ p: 1.5, borderRadius: 1, bgcolor: 'grey.100', textAlign: 'center' }}>
                                    <Typography variant="caption" color="text.secondary">Giro Z (Gz)</Typography>
                                    <Typography variant="body1" fontWeight="bold">{gz.toFixed(2)}</Typography>
                                </Box>
                            </Grid>
                        )}
                        {ax !== null && (
                            <Grid item xs={6} md={3}>
                                <Box sx={{ p: 1.5, borderRadius: 1, bgcolor: 'grey.100', textAlign: 'center' }}>
                                    <Typography variant="caption" color="text.secondary">Acel. X (Ax)</Typography>
                                    <Typography variant="body1" fontWeight="bold">{ax.toFixed(2)} m/s²</Typography>
                                </Box>
                            </Grid>
                        )}
                        {az !== null && (
                            <Grid item xs={6} md={3}>
                                <Box sx={{ p: 1.5, borderRadius: 1, bgcolor: 'grey.100', textAlign: 'center' }}>
                                    <Typography variant="caption" color="text.secondary">Acel. Z (Az)</Typography>
                                    <Typography variant="body1" fontWeight="bold">{az.toFixed(2)} m/s²</Typography>
                                </Box>
                            </Grid>
                        )}
                    </Grid>
                </Box>

                {/* Estado del rotativo */}
                {event.rotativoState !== undefined && event.rotativoState !== null && (
                    <Box sx={{ mb: 3 }}>
                        <Typography variant="h6" gutterBottom>
                            🚨 Estado del Rotativo
                        </Typography>
                        <Chip
                            label={
                                event.rotativoState === 1 ? '🔴 Encendido' :
                                event.rotativoState === 2 ? '🟢 Clave 2' :
                                event.rotativoState === 5 ? '🟣 Clave 5' :
                                '⚪ Apagado'
                            }
                            color={event.rotativoState > 0 ? 'error' : 'default'}
                            sx={{ fontSize: '14px', p: 1 }}
                        />
                    </Box>
                )}

                {/* Coordenadas */}
                <Box sx={{ mb: 2 }}>
                    <Typography variant="h6" gutterBottom>
                        📍 Ubicación
                    </Typography>
                    <Box sx={{
                        p: 2,
                        borderRadius: 1,
                        bgcolor: 'grey.50',
                        fontFamily: 'monospace',
                        fontSize: '12px'
                    }}>
                        <Typography variant="body2">
                            <strong>Latitud:</strong> {event.lat?.toFixed(6)}
                        </Typography>
                        <Typography variant="body2">
                            <strong>Longitud:</strong> {event.lng?.toFixed(6)}
                        </Typography>
                        {address && (
                            <Typography variant="body2" sx={{ mt: 1 }}>
                                <strong>Dirección:</strong> {address}
                            </Typography>
                        )}
                    </Box>
                </Box>

                {/* Categoría y descripción */}
                {event.category && (
                    <Box>
                        <Typography variant="h6" gutterBottom>
                            📝 Clasificación
                        </Typography>
                        <Chip
                            label={event.category}
                            sx={{ mb: 1 }}
                        />
                        {event.categoryDescription && (
                            <Typography variant="body2" color="text.secondary">
                                {event.categoryDescription}
                            </Typography>
                        )}
                    </Box>
                )}
            </DialogContent>

            <DialogActions sx={{ p: 2 }}>
                <Button onClick={onClose} variant="contained">
                    Cerrar
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default StabilityEventDetailModal;

