/**
 * ComparisonView - Comparador REAL con DOS visores completos
 * 
 * Usa DualTimelineViewer en modo dual para mostrar:
 * - DOS OperationalTimelinePlayer completos lado a lado
 * - Timeline scrubber en cada uno
 * - Stabilometre HUD en cada uno
 * - Controles de reproducción sincronizados
 * - Mapas, narrativas, daily summary en cada uno
 * 
 * @version 2.0 - COMPARADOR REAL
 * @date 2026-01-13
 */

import CloseIcon from '@mui/icons-material/Close';
import CompareIcon from '@mui/icons-material/CompareArrows';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import React, { useEffect, useState } from 'react';
import { apiService } from '../../services/api';
import { logger } from '../../utils/logger';
import { VehicleSessionSelector } from '../selectors/VehicleSessionSelector';
import { DualTimelineViewer } from './DualTimelineViewer';

interface ComparisonViewProps {
    open: boolean;
    onClose: () => void;
    initialSessionA?: {
        vehicleId: string;
        sessionId: string;
    };
}

interface SessionInfo {
    vehicleId: string;
    vehicleName: string;
    date: string; // YYYY-MM-DD
    sessionId: string;
}

export const ComparisonView: React.FC<ComparisonViewProps> = ({
    open,
    onClose,
    initialSessionA
}) => {
    // Estado para sesión A (principal)
    const [sessionA, setSessionA] = useState<SessionInfo | null>(null);
    const [loadingA, setLoadingA] = useState(false);

    // Estado para sesión B (comparación)
    const [vehicleIdB, setVehicleIdB] = useState('');
    const [sessionIdB, setSessionIdB] = useState('');
    const [sessionB, setSessionB] = useState<SessionInfo | null>(null);
    const [loadingB, setLoadingB] = useState(false);

    const [error, setError] = useState<string | null>(null);

    // Cargar sesión A inicial si viene como prop
    useEffect(() => {
        if (initialSessionA?.sessionId) {
            loadSessionInfo(initialSessionA.sessionId, 'A');
        } else if (initialSessionA?.vehicleId) {
            // Si solo viene vehicleId, necesitamos que el usuario seleccione sesión
            setSessionA({
                vehicleId: initialSessionA.vehicleId,
                vehicleName: '',
                date: '',
                sessionId: ''
            });
        }
    }, [initialSessionA]);

    // Cargar info de sesión A cuando se seleccione
    const handleSessionASelect = async (vehicleId: string, sessionId: string) => {
        if (sessionId) {
            await loadSessionInfo(sessionId, 'A');
        } else {
            setSessionA({
                vehicleId,
                vehicleName: '',
                date: '',
                sessionId: ''
            });
        }
    };

    // Cargar info de sesión B cuando se seleccione
    useEffect(() => {
        if (sessionIdB) {
            loadSessionInfo(sessionIdB, 'B');
        } else {
            setSessionB(null);
        }
    }, [sessionIdB]);

    const loadSessionInfo = async (sessionId: string, side: 'A' | 'B') => {
        const setLoading = side === 'A' ? setLoadingA : setLoadingB;
        const setSession = side === 'A' ? setSessionA : setSessionB;

        setLoading(true);
        setError(null);

        try {
            logger.info(`🔍 Cargando info de sesión ${side}:`, sessionId);

            // Obtener datos básicos de la sesión
            const response = await apiService.get<{ startTime?: string; vehicleId?: string; vehicleName?: string; sessionId?: string }>(`/api/stability/session/${sessionId}/data`);

            if (!response.success || !response.data) {
                throw new Error('No se pudieron cargar los datos de la sesión');
            }

            const sessionData = response.data;

            // Extraer fecha en formato YYYY-MM-DD
            const sessionDate = sessionData.startTime
                ? new Date(sessionData.startTime).toISOString().split('T')[0]
                : '';

            const sessionInfo: SessionInfo = {
                vehicleId: sessionData.vehicleId ?? '',
                vehicleName: sessionData.vehicleName || `Vehículo ${sessionData.vehicleId ?? ''}`,
                date: sessionDate,
                sessionId: sessionData.sessionId || sessionId
            };

            setSession(sessionInfo);
            logger.info(`✅ Sesión ${side} cargada:`, sessionInfo);
        } catch (err: unknown) {
            logger.error(`❌ Error cargando sesión ${side}:`, err);
            const msg = err instanceof Error ? err.message : 'Error desconocido';
            setError(`Error cargando sesión ${side}: ${msg}`);
            setSession(null);
        } finally {
            setLoading(false);
        }
    };

    const handleReset = () => {
        setVehicleIdB('');
        setSessionIdB('');
        setSessionB(null);
        setError(null);
    };

    const bothSessionsReady = sessionA && sessionA.date && sessionB && sessionB.date;

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth={false}
            fullWidth
            PaperProps={{
                sx: {
                    width: '98vw',
                    height: '98vh',
                    maxWidth: 'none',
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
                        Comparador Dual - Dos Visores Completos
                    </Typography>
                </Box>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                    {bothSessionsReady && (
                        <Button
                            size="small"
                            variant="outlined"
                            onClick={handleReset}
                            sx={{ color: 'white', borderColor: 'white' }}
                        >
                            Reset Sesión B
                        </Button>
                    )}
                    <IconButton onClick={onClose} sx={{ color: 'white' }}>
                        <CloseIcon />
                    </IconButton>
                </Box>
            </DialogTitle>

            <DialogContent sx={{ p: 2, bgcolor: 'background.default', height: 'calc(98vh - 64px)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                {error && (
                    <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
                        {error}
                    </Alert>
                )}

                {/* Selectores de sesiones */}
                <Box sx={{ mb: 2, display: 'flex', gap: 2 }}>
                    {/* Selector Sesión A */}
                    <Paper elevation={2} sx={{ p: 2, flex: 1, bgcolor: '#eff6ff', border: '2px solid #3b82f6' }}>
                        <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1, color: '#3b82f6' }}>
                            Sesión A (Principal)
                        </Typography>
                        {loadingA && <CircularProgress size={20} sx={{ mb: 1 }} />}
                        <VehicleSessionSelector
                            selectedVehicleId={sessionA?.vehicleId || ''}
                            selectedSessionId={sessionA?.sessionId || ''}
                            onVehicleChange={(vehicleId) => {
                                setSessionA({
                                    vehicleId,
                                    vehicleName: '',
                                    date: '',
                                    sessionId: ''
                                });
                            }}
                            onSessionChange={(sessionId) => {
                                if (sessionA?.vehicleId) {
                                    handleSessionASelect(sessionA.vehicleId, sessionId);
                                }
                            }}
                            showSessionSelector={true}
                        />
                        {sessionA && sessionA.date && (
                            <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                                {sessionA.vehicleName} · {new Date(sessionA.date).toLocaleDateString('es-ES')}
                            </Typography>
                        )}
                    </Paper>

                    {/* Selector Sesión B */}
                    <Paper elevation={2} sx={{ p: 2, flex: 1, bgcolor: '#f0fdf4', border: '2px solid #10b981' }}>
                        <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1, color: '#10b981' }}>
                            Sesión B (Comparación)
                        </Typography>
                        {loadingB && <CircularProgress size={20} sx={{ mb: 1 }} />}
                        <VehicleSessionSelector
                            selectedVehicleId={vehicleIdB}
                            selectedSessionId={sessionIdB}
                            onVehicleChange={setVehicleIdB}
                            onSessionChange={setSessionIdB}
                            showSessionSelector={true}
                        />
                        {sessionB && sessionB.date && (
                            <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                                {sessionB.vehicleName} · {new Date(sessionB.date).toLocaleDateString('es-ES')}
                            </Typography>
                        )}
                    </Paper>
                </Box>

                {/* Visor Dual */}
                {bothSessionsReady ? (
                    <Box sx={{ flex: 1, overflow: 'hidden' }}>
                        <DualTimelineViewer
                            mode="dual"
                            primaryVehicleId={sessionA.vehicleId}
                            primaryDate={sessionA.date}
                            comparisonSessionId={sessionB.sessionId}
                            onComparisonSelect={(sessionId) => {
                                if (!sessionId) {
                                    handleReset();
                                }
                            }}
                        />
                    </Box>
                ) : (
                    <Box sx={{
                        flex: 1,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexDirection: 'column',
                        gap: 2,
                        bgcolor: 'background.paper',
                        borderRadius: 2
                    }}>
                        <Typography variant="h6" color="text.secondary">
                            Selecciona dos sesiones para comparar
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            Usa los selectores de arriba para elegir las sesiones A y B
                        </Typography>
                    </Box>
                )}
            </DialogContent>
        </Dialog>
    );
};

export default ComparisonView;
