import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import React, { useEffect, useState } from 'react';
import { StabilityEvent } from '../types/stability';
interface NotificationManagerProps {
    events: StabilityEvent[];
    onEventAcknowledged: (eventId: string) => void;
}

export const NotificationManager: React.FC<NotificationManagerProps> = ({
    events,
    onEventAcknowledged
}) => {
    const [currentNotification, setCurrentNotification] = useState<StabilityEvent | null>(null);
    const [notifications, setNotifications] = useState<StabilityEvent[]>([]);

    useEffect(() => {
        const newEvents = events.filter(event => !event.acknowledged);
        setNotifications(prev => [...prev, ...newEvents]);
    }, [events]);

    const handleClose = (eventId: string) => {
        setCurrentNotification(null);
        setNotifications(prev => prev.filter(n => n.id !== eventId));
        onEventAcknowledged(eventId);
    };

    useEffect(() => {
        if (!currentNotification && notifications.length > 0) {
            setCurrentNotification(notifications[0]);
        }
    }, [currentNotification, notifications]);

    const getEventMessage = (event: StabilityEvent) => {
        const msg = event.message ?? 'Evento de estabilidad';
        const m = event.metrics;
        if (m && (m.ltr != null || m.ssf != null || m.drs != null)) {
            return `${msg} - LTR: ${(m.ltr ?? 0).toFixed(2)}, SSF: ${(m.ssf ?? 0).toFixed(2)}, DRS: ${(m.drs ?? 0).toFixed(2)}`;
        }
        return msg;
    };

    return (
        <Stack spacing={1}>
            <Snackbar
                open={!!currentNotification}
                autoHideDuration={6000}
                onClose={() => currentNotification && handleClose(currentNotification.id)}
                anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
            >
                <Alert
                    onClose={() => currentNotification && handleClose(currentNotification.id)}
                    severity={currentNotification?.resolved ? 'success' : currentNotification?.acknowledged ? 'warning' : 'error'}
                    variant="filled"
                    sx={{ width: '100%' }}
                >
                    {currentNotification && getEventMessage(currentNotification)}
                </Alert>
            </Snackbar>
        </Stack>
    );
}; 