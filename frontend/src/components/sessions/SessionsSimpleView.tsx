/**
 * SessionsSimpleView - Versión Simple de Sesiones y Recorridos
 * 
 * Vista básica para visualizar sesiones con mapa de ruta y eventos.
 * Esta es la versión original antes del Visor Operativo complejo.
 * 
 * @version 1.0
 * @date 2025-01-12
 */

import {
    Route
} from '@mui/icons-material';
import {
    Box,
    Card,
    CardContent,
    CircularProgress,
    Typography
} from '@mui/material';
import React, { useEffect, useState } from 'react';
import { apiService } from '../../services/api';
import { logger } from '../../utils/logger';
import RouteMapComponent from '../maps/RouteMapComponent';
import { VehicleSessionSelector } from '../selectors/VehicleSessionSelector';

interface Session {
    id: string;
    vehicleId: string;
    vehicleName: string;
    startTime: string;
    endTime: string;
    duration: string; // Now HH:MM string
    distance: number;
    status: 'completed' | 'active' | 'interrupted';
    route: any[];
    events: any[];
    avgSpeed: number;
    maxSpeed: number;
}

export const SessionsSimpleView: React.FC = () => {
    const [sessions, setSessions] = useState<Session[]>([]);
    const [selectedSession, setSelectedSession] = useState<Session | null>(null);
    const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
    const [selectedSessionId, setSelectedSessionId] = useState<string>('');
    const [sessionsLoading, setSessionsLoading] = useState(false);
    const [routeData, setRouteData] = useState<{
        route: Array<{ lat: number; lng: number; speed: number; timestamp: Date }>;
        events: Array<{ id: string; lat: number; lng: number; type: string; severity: string; timestamp: Date }>;
        session: any;
        stats: {
            validRoutePoints: number;
            validEvents: number;
            totalGpsPoints: number;
            totalEvents: number;
            skippedJumps?: number;
            maxDistanceBetweenPoints?: number;
        };
    } | null>(null);
    const [loadingRoute, setLoadingRoute] = useState(false);

    // Cargar sesiones cuando cambie el vehículo seleccionado
    useEffect(() => {
        const loadSessions = async () => {
            if (!selectedVehicleId) {
                setSessions([]);
                return;
            }

            setSessionsLoading(true);
            try {
                logger.info('🔍 SessionsSimpleView: cargando sesiones para vehículo:', selectedVehicleId);
                const response = await apiService.get(`/api/sessions?vehicleId=${selectedVehicleId}&limit=20`);
                
                if (response.success && response.data && Array.isArray(response.data)) {
                    logger.info('📊 SessionsSimpleView: respuesta sesiones:', response.data.length, 'sesiones');
                    
                    const processedSessions: Session[] = response.data
                        .filter((s: any) => (s.gpsPoints || s.pointsCount || 0) > 0) // Solo sesiones con GPS válidos
                        .map((session: any) => {
                            const startTime = session.startTime || session.startedAt;
                            const endTime = session.endTime || session.endedAt;
                            const duration = session.durationString || formatDuration(session.duration || 0);

                            return {
                                id: session.id,
                                vehicleId: session.vehicleId,
                                vehicleName: session.vehicleName || session.vehicle?.name || `Vehículo ${session.vehicleId}`,
                                startTime: startTime ? new Date(startTime).toLocaleString() : 'N/A',
                                endTime: endTime ? new Date(endTime).toLocaleString() : 'N/A',
                                duration: duration,
                                distance: parseFloat(session.distance) || parseFloat(session.summary?.km) || 0,
                                status: getSessionStatus(session),
                                route: session.route || [],
                                events: session.events || [],
                                avgSpeed: parseFloat(session.avgSpeed) || parseFloat(session.summary?.avgSpeed) || 0,
                                maxSpeed: parseFloat(session.maxSpeed) || parseFloat(session.summary?.maxSpeed) || 0
                            };
                        });

                    logger.info('✅ SessionsSimpleView: sesiones procesadas:', processedSessions.length);
                    if (processedSessions.length > 0) {
                        logger.info('📊 Primera sesión procesada:', processedSessions[0]);
                    }
                    setSessions(processedSessions);
                } else {
                    logger.warn('⚠️ SessionsSimpleView: no hay sesiones en la respuesta');
                    setSessions([]);
                }
            } catch (error) {
                logger.error('❌ SessionsSimpleView: error cargando sesiones:', error);
                setSessions([]);
            } finally {
                setSessionsLoading(false);
            }
        };

        loadSessions();
    }, [selectedVehicleId]);

    const formatDuration = (seconds: number): string => {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
    };

    const getSessionStatus = (session: any): 'completed' | 'active' | 'interrupted' => {
        if (session.status === 'completed') return 'completed';
        if (session.status === 'active') return 'active';
        return 'interrupted';
    };

    // Sincronizar selectedSession cuando cambie selectedSessionId
    useEffect(() => {
        if (selectedSessionId && sessions.length > 0) {
            const foundSession = sessions.find(s => s.id === selectedSessionId);
            if (foundSession && (!selectedSession || selectedSession.id !== foundSession.id)) {
                logger.info('🔄 Sincronizando sesión seleccionada:', foundSession);
                setSelectedSession(foundSession);
            }
        } else if (!selectedSessionId && selectedSession) {
            logger.info('🧹 Limpiando sesión seleccionada');
            setSelectedSession(null);
        }
    }, [selectedSessionId, sessions, selectedSession]);

    // Cargar datos de la ruta cuando cambie la sesión seleccionada
    useEffect(() => {
        const loadRouteData = async () => {
            if (!selectedSessionId) {
                setRouteData(null);
                return;
            }

            setLoadingRoute(true);
            try {
                logger.info('🗺️ Cargando datos de ruta para sesión:', selectedSessionId);
                const response = await apiService.get<{ success: boolean; data: any }>(`/api/session-route/${selectedSessionId}`);
                if (response.success && response.data) {
                    logger.info('✅ Datos de ruta cargados:', response.data);
                    setRouteData(response.data);
                } else {
                    logger.warn('⚠️ No se pudieron cargar los datos de la ruta');
                    setRouteData(null);
                }
            } catch (error) {
                logger.error('❌ Error cargando datos de ruta:', error);
                setRouteData(null);
            } finally {
                setLoadingRoute(false);
            }
        };

        loadRouteData();
    }, [selectedSessionId]);

    if (sessionsLoading) {
        return (
            <Box sx={{ 
                height: 'calc(100vh - 140px)', 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center',
                bgcolor: '#f5f5f5',
                flexDirection: 'column',
                gap: 2,
                m: 0,
                p: 0
            }}>
                <CircularProgress size={50} thickness={4} sx={{ color: '#1976d2' }} />
                <Box sx={{ textAlign: 'center' }}>
                    <Typography variant="body1" sx={{ fontWeight: 500, color: '#333' }}>
                        Cargando sesiones...
                    </Typography>
                </Box>
            </Box>
        );
    }

    logger.info('🔍 SessionsSimpleView render:', {
        sessions: sessions.length,
        selectedVehicleId,
        selectedSessionId,
        selectedSession: !!selectedSession,
        availableSessionIds: sessions.map(s => s.id),
        selectedSessionFound: sessions.find(s => s.id === selectedSessionId)
    });

    return (
        <Box sx={{ 
            height: 'calc(100vh - 140px)', 
            display: 'flex', 
            flexDirection: 'column', 
            bgcolor: '#f5f5f5', 
            width: '100%', 
            m: 0, 
            p: 0,
            overflow: 'hidden'
        }}>
            {/* Barra superior con filtros compactos */}
            <Box sx={{ 
                bgcolor: 'white', 
                borderBottom: '1px solid #e0e0e0',
                px: 2,
                py: 0.75,
                flexShrink: 0,
                boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
            }}>
                <VehicleSessionSelector
                    selectedVehicleId={selectedVehicleId}
                    selectedSessionId={selectedSessionId}
                    onVehicleChange={setSelectedVehicleId}
                    onSessionChange={setSelectedSessionId}
                    showSessionSelector={true}
                />
            </Box>

            {/* Mapa con ruta y eventos */}
            <Box sx={{ flex: 1, minHeight: 0, p: 0.5, overflow: 'hidden' }}>
                <Card sx={{ 
                    height: '100%', 
                    boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
                    borderRadius: 1,
                    overflow: 'hidden'
                }}>
                    <CardContent sx={{ height: '100%', p: 0 }}>
                        {(selectedSession || (selectedSessionId && sessions.length > 0)) ? (
                            <Box sx={{ height: '100%', position: 'relative', display: 'flex', flexDirection: 'column' }}>

                                {/* Mapa real con datos GPS */}
                                <Box sx={{ flex: 1, minHeight: 0, position: 'relative' }}>
                                    {loadingRoute ? (
                                        <Box sx={{
                                            height: '100%',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            bgcolor: '#fafafa',
                                            flexDirection: 'column',
                                            gap: 2
                                        }}>
                                            <CircularProgress size={50} thickness={4} sx={{ color: '#1976d2' }} />
                                            <Typography variant="body1" sx={{ fontWeight: 500, color: '#333' }}>
                                                Cargando ruta...
                                            </Typography>
                                        </Box>
                                    ) : routeData ? (
                                        <>
                                            {logger.info('🗺️ Renderizando mapa con datos:', {
                                                routePoints: routeData.route.length,
                                                events: routeData.events.length,
                                                center: routeData.route.length > 0 && routeData.route[0] ? [routeData.route[0].lat, routeData.route[0].lng] : [40.4168, -3.7038]
                                            })}
                                            <RouteMapComponent
                                                center={routeData.route.length > 0 && routeData.route[0] ?
                                                    [routeData.route[0].lat, routeData.route[0].lng] :
                                                    [40.4168, -3.7038]
                                                }
                                                zoom={13}
                                                height="100%"
                                                route={routeData.route}
                                                events={routeData.events}
                                                vehicleName={routeData.session.vehicleName}
                                            />
                                        </>
                                    ) : (
                                        <Box sx={{
                                            height: '100%',
                                            bgcolor: '#fafafa',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            position: 'relative',
                                            overflow: 'hidden'
                                        }}>
                                            {/* Placeholder mejorado */}
                                            <Box sx={{
                                                display: 'flex',
                                                flexDirection: 'column',
                                                alignItems: 'center',
                                                gap: 1.5,
                                                textAlign: 'center',
                                                p: 2
                                            }}>
                                                <Box sx={{
                                                    width: 70,
                                                    height: 70,
                                                    borderRadius: '50%',
                                                    bgcolor: '#ffebee',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center'
                                                }}>
                                                    <Route sx={{ fontSize: 35, color: '#d32f2f' }} />
                                                </Box>
                                                
                                                <Typography variant="body1" sx={{ color: '#333', fontWeight: 600, fontSize: '0.95rem' }}>
                                                    No hay datos de ruta
                                                </Typography>
                                                <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 300, fontSize: '0.85rem' }}>
                                                    Esta sesión no contiene datos GPS válidos.
                                                </Typography>
                                            </Box>
                                        </Box>
                                    )}
                                </Box>

                                {/* Panel de estadísticas mejorado */}
                                {routeData && (
                                    <Box sx={{
                                        position: 'absolute',
                                        top: 8,
                                        left: 8,
                                        bgcolor: 'white',
                                        borderRadius: 1.5,
                                        zIndex: 1000,
                                        maxWidth: '280px',
                                        boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
                                        overflow: 'hidden'
                                    }}>
                                        {/* Encabezado */}
                                        <Box sx={{
                                            bgcolor: '#1976d2',
                                            color: 'white',
                                            px: 1.5,
                                            py: 0.75,
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 0.75
                                        }}>
                                            <Route sx={{ fontSize: 18 }} />
                                            <Typography variant="body2" sx={{ fontWeight: 600, fontSize: '0.875rem' }}>
                                                {routeData.session.vehicleName}
                                            </Typography>
                                        </Box>

                                        {/* Contenido */}
                                        <Box sx={{ p: 1.5 }}>
                                            {/* Fecha */}
                                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1, fontSize: '0.7rem' }}>
                                                {new Date(routeData.session.startTime).toLocaleDateString('es-ES', { 
                                                    year: 'numeric', 
                                                    month: 'short', 
                                                    day: 'numeric' 
                                                })}
                                            </Typography>

                                            {/* Estadísticas en grid */}
                                            <Box sx={{ display: 'grid', gap: 0.5 }}>
                                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.75rem' }}>
                                                        Puntos GPS:
                                                    </Typography>
                                                    <Typography variant="caption" sx={{ fontWeight: 600, color: '#1976d2', fontSize: '0.75rem' }}>
                                                        {routeData.stats.validRoutePoints.toLocaleString()}
                                                    </Typography>
                                                </Box>

                                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.75rem' }}>
                                                        Eventos:
                                                    </Typography>
                                                    <Typography variant="caption" sx={{ fontWeight: 600, color: routeData.stats.validEvents > 0 ? '#d32f2f' : '#1976d2', fontSize: '0.75rem' }}>
                                                        {routeData.stats.validEvents}
                                                    </Typography>
                                                </Box>

                                                {routeData.stats.skippedJumps && routeData.stats.skippedJumps > 0 && (
                                                    <Box sx={{ 
                                                        display: 'flex', 
                                                        justifyContent: 'space-between', 
                                                        alignItems: 'center',
                                                        bgcolor: '#fff3e0',
                                                        px: 0.75,
                                                        py: 0.25,
                                                        borderRadius: 0.5,
                                                        mt: 0.25
                                                    }}>
                                                        <Typography variant="caption" sx={{ color: '#e65100', fontSize: '0.7rem' }}>
                                                            Saltos filtrados:
                                                        </Typography>
                                                        <Typography variant="caption" sx={{ fontWeight: 600, color: '#e65100', fontSize: '0.7rem' }}>
                                                            {routeData.stats.skippedJumps}
                                                        </Typography>
                                                    </Box>
                                                )}
                                            </Box>

                                            {/* Nota informativa */}
                                            {routeData.stats.skippedJumps && routeData.stats.skippedJumps > 0 && (
                                                <Typography variant="caption" sx={{
                                                    display: 'block',
                                                    mt: 0.75,
                                                    pt: 0.75,
                                                    borderTop: '1px solid #e0e0e0',
                                                    fontSize: '0.65rem',
                                                    fontStyle: 'italic',
                                                    color: '#666',
                                                    lineHeight: 1.3
                                                }}>
                                                    Saltos GPS &gt;{routeData.stats.maxDistanceBetweenPoints}m filtrados
                                                </Typography>
                                            )}
                                        </Box>
                                    </Box>
                                )}
                            </Box>
                        ) : (
                            <Box sx={{
                                height: '100%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexDirection: 'column',
                                gap: 1.5,
                                bgcolor: '#fafafa',
                                p: 2
                            }}>
                                <Box sx={{
                                    width: 80,
                                    height: 80,
                                    borderRadius: '50%',
                                    bgcolor: '#e3f2fd',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                }}>
                                    <Route sx={{ fontSize: 40, color: '#1976d2' }} />
                                </Box>
                                
                                <Box sx={{ textAlign: 'center', maxWidth: 350 }}>
                                    <Typography variant="h6" sx={{ fontWeight: 600, color: '#333', mb: 0.5, fontSize: '1rem' }}>
                                        {sessions.length > 0 ? 'Selecciona una sesión' : 'No hay sesiones disponibles'}
                                    </Typography>
                                    <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.85rem' }}>
                                        {sessions.length > 0
                                            ? 'Elige un vehículo y una sesión para visualizar la ruta en el mapa.'
                                            : 'No se encontraron sesiones con datos GPS válidos.'
                                        }
                                    </Typography>
                                </Box>

                                {sessions.length > 0 && (
                                    <Box sx={{
                                        bgcolor: '#e8f5e9',
                                        px: 2,
                                        py: 0.5,
                                        borderRadius: 1,
                                        border: '1px solid #c8e6c9'
                                    }}>
                                        <Typography variant="caption" sx={{ color: '#2e7d32', fontWeight: 500, fontSize: '0.75rem' }}>
                                            ✓ {sessions.length} sesión{sessions.length !== 1 ? 'es' : ''}
                                        </Typography>
                                    </Box>
                                )}
                            </Box>
                        )}
                    </CardContent>
                </Card>
            </Box>
        </Box>
    );
};
