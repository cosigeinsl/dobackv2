/**
 * Página de historial de notificaciones (centro de notificaciones completo).
 * Permite ver todas las notificaciones (leídas y no leídas) y marcar como leídas.
 */

import DoneAllIcon from '@mui/icons-material/DoneAll';
import NotificationsIcon from '@mui/icons-material/Notifications';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CircularProgress from '@mui/material/CircularProgress';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useMemo } from 'react';
import { useNotifications } from '../hooks/useNotifications';
import { useAuth } from '../contexts/AuthContext';

export default function NotificacionesPage() {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
    
    const { user } = useAuth();
    const { list, loading, error, unreadCount, markAsRead, markAllAsRead } = useNotifications(!!user);

    const sortedList = useMemo(() => {
        return [...list].sort((a, b) => {
            const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
            const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
            return tb - ta;
        });
    }, [list]);

    return (
        <Box sx={{ p: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                <NotificationsIcon color="primary" />
                <Typography variant="h5" component="h1">Notificaciones</Typography>
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Historial de notificaciones. Si marcas como leídas por error, aquí siguen visibles todas.
            </Typography>
            <Card sx={{ mt: 2 }}>
                <CardContent>
                    {unreadCount > 0 && (
                        <Button
                            startIcon={<DoneAllIcon />}
                            variant="outlined"
                            size="small"
                            onClick={() => markAllAsRead()}
                            sx={{ mb: 2 }}
                        >
                            Marcar todas como leídas
                        </Button>
                    )}
                    {loading && (
                        <Box display="flex" justifyContent="center" py={4}>
                            <CircularProgress />
                        </Box>
                    )}
                    {error && (
                        <Typography color="error" sx={{ py: 2 }}>
                            {error}
                        </Typography>
                    )}
                    {!loading && !error && sortedList.length === 0 && (
                        <Typography color="text.secondary" sx={{ py: 3 }}>
                            No tienes notificaciones.
                        </Typography>
                    )}
                    {!loading && sortedList.length > 0 && (
                        <List dense disablePadding>
                            {sortedList.map((n) => (
                                <ListItem key={n.id} disablePadding divider>
                                    <ListItemButton
                                        onClick={() => n.status !== 'READ' && markAsRead(n.id)}
                                        sx={{ opacity: n.status === 'READ' ? 0.85 : 1 }}
                                    >
                                        <ListItemText
                                            primary={n.message}
                                            secondary={n.createdAt ? new Date(n.createdAt).toLocaleString() : ''}
                                            primaryTypographyProps={{ fontSize: '0.9rem' }}
                                            secondaryTypographyProps={{ fontSize: '0.8rem' }}
                                        />
                                        {n.status !== 'READ' && (
                                            <Typography component="span" variant="caption" color="primary" sx={{ ml: 1 }}>
                                                Sin leer
                                            </Typography>
                                        )}
                                    </ListItemButton>
                                </ListItem>
                            ))}
                        </List>
                    )}
                </CardContent>
            </Card>
        </Box>
    );
}
