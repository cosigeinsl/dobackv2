import Warning from '@mui/icons-material/Warning';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import React, { useState } from 'react';
import { useDispatch } from 'react-redux';
import { t } from "../i18n";
import { addAlert } from '../store/slices/alertSlice';

/** Datos de telemetría en tiempo real usados para umbrales (speed, ángulos, aceleración) */
interface TelemetryMonitorSnapshot {
    speed?: number;
    roll_angle?: number;
    pitch_angle?: number;
    lateral_acc?: number;
}

interface TelemetryMonitorProps {
    vehicleId: string;
}

interface Alert {
    id: number;
    vehicleId: string;
    type: string;
    message: string;
    status: string;
    createdAt: string;
    updatedAt: string;
    timestamp: string;
    /** 'critical' | 'warning' from createAlert level */
    level?: string;
}

const ALARM_THRESHOLDS = {
    speed: {
        warning: 80,
        critical: 100
    },
    roll_angle: {
        warning: 15,
        critical: 25
    },
    pitch_angle: {
        warning: 15,
        critical: 25
    },
    lateral_acc: {
        warning: 0.3,
        critical: 0.5
    }
};

export const TelemetryMonitor: React.FC<TelemetryMonitorProps> = ({ vehicleId }) => {
    const [activeAlerts, setActiveAlerts] = useState<Alert[]>([]);
    const dispatch = useDispatch();

    const _checkThresholds = (data: TelemetryMonitorSnapshot) => {
        const newAlerts: Alert[] = [];
        const speed = data.speed ?? 0;
        const rollAngle = data.roll_angle ?? 0;
        const pitchAngle = data.pitch_angle ?? 0;
        const lateralAcc = data.lateral_acc ?? 0;

        if (speed > ALARM_THRESHOLDS.speed.critical) {
            newAlerts.push(createAlert('SPEED', 'critical', speed));
        } else if (speed > ALARM_THRESHOLDS.speed.warning) {
            newAlerts.push(createAlert('SPEED', 'warning', speed));
        }

        if (Math.abs(rollAngle) > ALARM_THRESHOLDS.roll_angle.critical) {
            newAlerts.push(createAlert('ROLL_ANGLE', 'critical', rollAngle));
        } else if (Math.abs(rollAngle) > ALARM_THRESHOLDS.roll_angle.warning) {
            newAlerts.push(createAlert('ROLL_ANGLE', 'warning', rollAngle));
        }

        if (Math.abs(pitchAngle) > ALARM_THRESHOLDS.pitch_angle.critical) {
            newAlerts.push(createAlert('PITCH_ANGLE', 'critical', pitchAngle));
        } else if (Math.abs(pitchAngle) > ALARM_THRESHOLDS.pitch_angle.warning) {
            newAlerts.push(createAlert('PITCH_ANGLE', 'warning', pitchAngle));
        }

        if (Math.abs(lateralAcc) > ALARM_THRESHOLDS.lateral_acc.critical) {
            newAlerts.push(createAlert('LATERAL_ACC', 'critical', lateralAcc));
        } else if (Math.abs(lateralAcc) > ALARM_THRESHOLDS.lateral_acc.warning) {
            newAlerts.push(createAlert('LATERAL_ACC', 'warning', lateralAcc));
        }

        setActiveAlerts(newAlerts);
        newAlerts.forEach(alert => {
            dispatch(addAlert({
                id: alert.id.toString(),
                type: alert.type === 'critical' ? 'error' : 'warning',
                message: alert.message,
                timestamp: alert.timestamp,
                severity: alert.level === 'critical' ? 'critical' : 'high',
                status: 'active'
            }));
        });
    };

    const createAlert = (type: string, level: string, value: number): Alert => {
        const timestamp = new Date().toISOString();
        return {
            id: Date.now(),
            vehicleId,
            type: 'telemetry',
            message: `${type} Alert: Value ${value.toFixed(2)} exceeds threshold`,
            status: 'active',
            createdAt: timestamp,
            updatedAt: timestamp,
            timestamp,
            level
        };
    };

    return (
        <Box sx={{ p: 2 }}>
            <Grid container spacing={2}>
                <Grid item xs={12} md={4}>
                    <Card>
                        <CardContent>
                            <Typography variant="h6" gutterBottom>
                                {t('active_alerts')}</Typography>
                            {activeAlerts.map((alert) => (
                                <Box
                                    key={alert.id}
                                    sx={{
                                        p: 1,
                                        mb: 1,
                                        borderRadius: 1,
                                        bgcolor: alert.type === 'critical' ? 'error.light' : 'warning.light',
                                        display: 'flex',
                                        alignItems: 'center'
                                    }}
                                >
                                    <Warning sx={{ mr: 1 }} />
                                    <Typography variant="body2">{alert.message}</Typography>
                                </Box>
                            ))}
                        </CardContent>
                    </Card>
                </Grid>
            </Grid>
        </Box>
    );
}; 