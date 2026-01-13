/**
 * ComparisonView - Vista de comparación dual de sesiones
 * 
 * Permite comparar dos sesiones lado a lado con:
 * - Dos mapas con rutas y eventos
 * - Estadísticas comparativas
 * - Selector de sesiones independiente
 * 
 * @version 1.0
 * @date 2026-01-13
 */

import React, { useState, useEffect } from 'react';
import {
    Dialog,
    DialogTitle,
    DialogContent,
    Box,
    IconButton,
    Typography,
    Grid,
    Paper,
    CircularProgress,
    Alert,
    Divider,
    Button
} from '@mui/material';
import {
    Close as CloseIcon,
    CompareArrows as CompareIcon,
    Refresh as RefreshIcon
} from '@mui/icons-material';
import RouteMapComponent from '../maps/RouteMapComponent';
import { VehicleSessionSelector } from '../selectors/VehicleSessionSelector';
import { ComparisonStats } from './ComparisonStats';
import { apiService } from '../../services/api';
import { logger } from '../../utils/logger';

interface ComparisonViewProps {
    open: boolean;
    onClose: () => void;
    initialSessionA?: {
        vehicleId: string;
        sessionId: string;
    };
}

interface SessionData {
    sessionId: string;
    vehicleId: string;
    vehicleName: string;
    date: string;
    duration: number;
    distance: number;
    avgSpeed: number;
    maxSpeed: number;
    eventCount: number;
    rotativoTime?: number;
    route: Array<{ lat: number; lng: number; speed: number; timestamp: Date }>;
    events: Array<any>;
}

export const ComparisonView: React.FC<ComparisonViewProps> = ({
    open,
    onClose,
    initialSessionA
}) => {
    // Estados para sesión A
    const [vehicleIdA, setVehicleIdA] = useState(initialSessionA?.vehicleId || '');
    const [sessionIdA, setSessionIdA] = useState(initialSessionA?.sessionId || '');
    const [sessionDataA, setSessionDataA] = useState<SessionData | null>(null);
    const [loadingA, setLoadingA] = useState(false);

    // Estados para sesión B
    const [vehicleIdB, setVehicleIdB] = useState('');
    const [sessionIdB, setSessionIdB] = useState('');
    const [sessionDataB, setSessionDataB] = useState<SessionData | null>(null);
    const [loadingB, setLoadingB] = useState(false);

    const [error, setError] = useState<string | null>(null);

    // Cargar sesión A cuando se seleccione
    useEffect(() => {
        if (sessionIdA) {
            loadSessionData(sessionIdA, 'A');
        } else {
            setSessionDataA(null);
        }
    }, [sessionIdA]);

    // Cargar sesión B cuando se seleccione
    useEffect(() => {
        if (sessionIdB) {
            loadSessionData(sessionIdB, 'B');
        } else {
            setSessionDataB(null);
        }
    }, [sessionIdB]);

    const loadSessionData = async (sessionId: string, side: 'A' | 'B') => {
        const setLoading = side === 'A' ? setLoadingA : setLoadingB;
        const setData = side === 'A' ? setSessionDataA : setSessionDataB;

        setLoading(true);
        setError(null);

        try {
            logger.info(`🔍 Cargando datos para sesión ${side}:`, sessionId);

            // Cargar datos de ruta
            const routeResponse = await apiService.get(`/api/session-route/${sessionId}`);
            
            if (!routeResponse.success || !routeResponse.data) {
                throw new Error('No se pudieron cargar los datos de la sesión');
            }

            const { route, events, session, stats } = routeResponse.data;

            // Construir objeto de sesión
            const sessionData: SessionData = {
                sessionId: session.id,
                vehicleId: session.vehicleId,
                vehicleName: session.vehicleName,
                date: session.startTime,
                duration: session.durationSeconds || 0,
                distance: session.distance || 0,
                avgSpeed: session.avgSpeed || 0,
                maxSpeed: session.maxSpeed || 0,
                eventCount: stats?.validEvents || events.length,
                rotativoTime: session.rotativoTime,
                route: route || [],
                events: events || []
            };

            setData(sessionData);
            logger.info(`✅ Sesión ${side} cargada:`, sessionData);
        } catch (err: any) {
            logger.error(`❌ Error cargando sesión ${side}:`, err);
            setError(`Error cargando sesión ${side}: ${err.message}`);
            setData(null);
        } finally {
            setLoading(false);
        }
    };

    const handleSwap = () => {
        // Intercambiar sesiones A y B
        const tempVehicle = vehicleIdA;
        const tempSession = sessionIdA;
        const tempData = sessionDataA;

        setVehicleIdA(vehicleIdB);
        setSessionIdA(sessionIdB);
        setSessionDataA(sessionDataB);

        setVehicleIdB(tempVehicle);
        setSessionIdB(tempSession);
        setSessionDataB(tempData);

        logger.info('🔄 Sesiones intercambiadas');
    };

    const handleReset = () => {
        // Reset sesión B (A se mantiene)
        setVehicleIdB('');
        setSessionIdB('');
        setSessionDataB(null);
        setError(null);
    };

    const bothSessionsLoaded = sessionDataA && sessionDataB;

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth={false}
            fullWidth
            PaperProps={{
                sx: {
                    width: '95vw',
                    height: '95vh',
                    maxWidth: '1800px',
                    borderRadius: 2
                }
            }}
        >
            <DialogTitle sx={{
                bgcolor: 'primary.main',
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                py: 1.5
            }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <CompareIcon />
                    <Typography variant="h6" component="span">
                        Comparador de Sesiones
                    </Typography>
                </Box>
                <Box sx={{ display: 'flex', gap: 1 }}>
                    {bothSessionsLoaded && (
                        <>
                            <IconButton
                                size="small"
                                onClick={handleSwap}
                                sx={{ color: 'white' }}
                                title="Intercambiar sesiones"
                            >
                                <RefreshIcon />
                            </IconButton>
                            <Button
                                size="small"
                                variant="outlined"
                                onClick={handleReset}
                                sx={{ color: 'white', borderColor: 'white' }}
                            >
                                Reset
                            </Button>
                        </>
                    )}
                    <IconButton onClick={onClose} sx={{ color: 'white' }}>
                        <CloseIcon />
                    </IconButton>
                </Box>
            </DialogTitle>

            <DialogContent sx={{ p: 2, bgcolor: 'background.default' }}>
                {error && (
                    <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
                        {error}
                    </Alert>
                )}

                <Grid container spacing={2}>
                    {/* Columna Sesión A */}
                    <Grid item xs={12} md={6}>
                        <Paper elevation={3} sx={{ p: 2, height: '100%', borderRadius: 2, border: '2px solid #3b82f6' }}>
                            <Box sx={{
                                bgcolor: '#eff6ff',
                                px: 2,
                                py: 1,
                                borderRadius: 1,
                                mb: 2,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between'
                            }}>
                                <Typography variant="subtitle1" fontWeight="bold" sx={{ color: '#3b82f6' }}>
                                    Sesión A
                                </Typography>
                                {loadingA && <CircularProgress size={20} />}
                            </Box>

                            {/* Selector de vehículo y sesión A */}
                            <VehicleSessionSelector
                                selectedVehicleId={vehicleIdA}
                                selectedSessionId={sessionIdA}
                                onVehicleChange={setVehicleIdA}
                                onSessionChange={setSessionIdA}
                                showSessionSelector={true}
                            />

                            {sessionDataA ? (
                                <Box sx={{ mt: 2 }}>
                                    {/* Info sesión A */}
                                    <Box sx={{ mb: 2, p: 1.5, bgcolor: '#eff6ff', borderRadius: 1 }}>
                                        <Typography variant="caption" color="text.secondary" display="block">
                                            {sessionDataA.vehicleName}
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            {new Date(sessionDataA.date).toLocaleString('es-ES')}
                                        </Typography>
                                    </Box>

                                    {/* Mapa A */}
                                    <Box sx={{ height: 400, borderRadius: 1, overflow: 'hidden', mb: 2 }}>
                                        {sessionDataA.route.length > 0 ? (
                                            <RouteMapComponent
                                                center={[sessionDataA.route[0].lat, sessionDataA.route[0].lng]}
                                                zoom={13}
                                                height="100%"
                                                route={sessionDataA.route}
                                                events={sessionDataA.events}
                                                vehicleName={sessionDataA.vehicleName}
                                            />
                                        ) : (
                                            <Box sx={{
                                                height: '100%',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                bgcolor: '#f5f5f5'
                                            }}>
                                                <Typography variant="body2" color="text.secondary">
                                                    No hay datos GPS para esta sesión
                                                </Typography>
                                            </Box>
                                        )}
                                    </Box>

                                    {/* Stats rápidas A */}
                                    <Grid container spacing={1}>
                                        <Grid item xs={6}>
                                            <Paper sx={{ p: 1, textAlign: 'center', bgcolor: '#eff6ff' }}>
                                                <Typography variant="caption" color="text.secondary">Eventos</Typography>
                                                <Typography variant="h6" fontWeight="bold">{sessionDataA.eventCount}</Typography>
                                            </Paper>
                                        </Grid>
                                        <Grid item xs={6}>
                                            <Paper sx={{ p: 1, textAlign: 'center', bgcolor: '#eff6ff' }}>
                                                <Typography variant="caption" color="text.secondary">Distancia</Typography>
                                                <Typography variant="h6" fontWeight="bold">{sessionDataA.distance.toFixed(1)} km</Typography>
                                            </Paper>
                                        </Grid>
                                    </Grid>
                                </Box>
                            ) : (
                                <Box sx={{ mt: 4, textAlign: 'center', py: 8 }}>
                                    <Typography variant="body2" color="text.secondary">
                                        Selecciona un vehículo y sesión para comparar
                                    </Typography>
                                </Box>
                            )}
                        </Paper>
                    </Grid>

                    {/* Columna Sesión B */}
                    <Grid item xs={12} md={6}>
                        <Paper elevation={3} sx={{ p: 2, height: '100%', borderRadius: 2, border: '2px solid #10b981' }}>
                            <Box sx={{
                                bgcolor: '#f0fdf4',
                                px: 2,
                                py: 1,
                                borderRadius: 1,
                                mb: 2,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between'
                            }}>
                                <Typography variant="subtitle1" fontWeight="bold" sx={{ color: '#10b981' }}>
                                    Sesión B
                                </Typography>
                                {loadingB && <CircularProgress size={20} />}
                            </Box>

                            {/* Selector de vehículo y sesión B */}
                            <VehicleSessionSelector
                                selectedVehicleId={vehicleIdB}
                                selectedSessionId={sessionIdB}
                                onVehicleChange={setVehicleIdB}
                                onSessionChange={setSessionIdB}
                                showSessionSelector={true}
                            />

                            {sessionDataB ? (
                                <Box sx={{ mt: 2 }}>
                                    {/* Info sesión B */}
                                    <Box sx={{ mb: 2, p: 1.5, bgcolor: '#f0fdf4', borderRadius: 1 }}>
                                        <Typography variant="caption" color="text.secondary" display="block">
                                            {sessionDataB.vehicleName}
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            {new Date(sessionDataB.date).toLocaleString('es-ES')}
                                        </Typography>
                                    </Box>

                                    {/* Mapa B */}
                                    <Box sx={{ height: 400, borderRadius: 1, overflow: 'hidden', mb: 2 }}>
                                        {sessionDataB.route.length > 0 ? (
                                            <RouteMapComponent
                                                center={[sessionDataB.route[0].lat, sessionDataB.route[0].lng]}
                                                zoom={13}
                                                height="100%"
                                                route={sessionDataB.route}
                                                events={sessionDataB.events}
                                                vehicleName={sessionDataB.vehicleName}
                                            />
                                        ) : (
                                            <Box sx={{
                                                height: '100%',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                bgcolor: '#f5f5f5'
                                            }}>
                                                <Typography variant="body2" color="text.secondary">
                                                    No hay datos GPS para esta sesión
                                                </Typography>
                                            </Box>
                                        )}
                                    </Box>

                                    {/* Stats rápidas B */}
                                    <Grid container spacing={1}>
                                        <Grid item xs={6}>
                                            <Paper sx={{ p: 1, textAlign: 'center', bgcolor: '#f0fdf4' }}>
                                                <Typography variant="caption" color="text.secondary">Eventos</Typography>
                                                <Typography variant="h6" fontWeight="bold">{sessionDataB.eventCount}</Typography>
                                            </Paper>
                                        </Grid>
                                        <Grid item xs={6}>
                                            <Paper sx={{ p: 1, textAlign: 'center', bgcolor: '#f0fdf4' }}>
                                                <Typography variant="caption" color="text.secondary">Distancia</Typography>
                                                <Typography variant="h6" fontWeight="bold">{sessionDataB.distance.toFixed(1)} km</Typography>
                                            </Paper>
                                        </Grid>
                                    </Grid>
                                </Box>
                            ) : (
                                <Box sx={{ mt: 4, textAlign: 'center', py: 8 }}>
                                    <Typography variant="body2" color="text.secondary">
                                        Selecciona un vehículo y sesión para comparar
                                    </Typography>
                                </Box>
                            )}
                        </Paper>
                    </Grid>

                    {/* Comparación estadística (full width abajo) */}
                    {bothSessionsLoaded && (
                        <Grid item xs={12}>
                            <ComparisonStats
                                sessionA={{
                                    vehicleName: sessionDataA.vehicleName,
                                    date: sessionDataA.date,
                                    duration: sessionDataA.duration,
                                    distance: sessionDataA.distance,
                                    avgSpeed: sessionDataA.avgSpeed,
                                    maxSpeed: sessionDataA.maxSpeed,
                                    eventCount: sessionDataA.eventCount,
                                    rotativoTime: sessionDataA.rotativoTime
                                }}
                                sessionB={{
                                    vehicleName: sessionDataB.vehicleName,
                                    date: sessionDataB.date,
                                    duration: sessionDataB.duration,
                                    distance: sessionDataB.distance,
                                    avgSpeed: sessionDataB.avgSpeed,
                                    maxSpeed: sessionDataB.maxSpeed,
                                    eventCount: sessionDataB.eventCount,
                                    rotativoTime: sessionDataB.rotativoTime
                                }}
                            />
                        </Grid>
                    )}
                </Grid>
            </DialogContent>
        </Dialog>
    );
};

export default ComparisonView;
