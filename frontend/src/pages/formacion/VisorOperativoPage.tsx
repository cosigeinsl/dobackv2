/**
 * VisorOperativoPage - Visor Operativo Completo para Formación
 * 
 * Incluye:
 * - Barra de filtros (vehículo + fecha)
 * - Timeline con reproducción animada
 * - Controles de velocidad
 * - Mapa GPS en tiempo real
 * - Métricas operativas actualizándose
 * - Próximos eventos
 * - Narrativas IA
 * 
 * @version 7.0 - VISOR OPERATIVO COMPLETO
 * @date 2026-01-13
 */

import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Typography, Paper } from '@mui/material';
import { useGlobalFilters } from '../../hooks/useGlobalFilters';
import GlobalFiltersBar from '../../components/filters/GlobalFiltersBar';
import { DualTimelineViewer } from '../../components/formacion/DualTimelineViewer';
import { SaveCaseStudyModal } from '../../components/formacion/SaveCaseStudyModal';
import { EvaluateSessionModal } from '../../components/formacion/EvaluateSessionModal';
import { StabilityHUD3D } from '../../components/formacion/StabilityHUD3D';
import { FormacionReportButton } from '../../components/formacion/FormacionReportButton';
import { useSessionsTimeline, useSessionsData } from '../../hooks/useUnifiedDataLoader';
import { logger } from '../../utils/logger';

export const VisorOperativoPage: React.FC = () => {
    const navigate = useNavigate();
    const { filters } = useGlobalFilters();
    
    // Estados para modales de formación (solo para otros modales)
    const [saveCaseModalOpen, setSaveCaseModalOpen] = useState(false);
    const [evaluateModalOpen, setEvaluateModalOpen] = useState(false);

    // Extraer vehículo y fecha de filtros
    const selectedVehicleId = filters.vehicles?.[0] || '';
    const selectedDate = filters.dateRange?.start || '';

    // Obtener sesiones para calcular sessionIds
    // ✅ CORRECCIÓN: Pasar fechas y vehículo específicos para sobrescribir filtros globales
    // Cuando se selecciona un solo día, usar ese mismo día para startDate y endDate
    const normalizedDate = selectedDate.includes('/') 
        ? selectedDate.split('/').reverse().join('-').replace(/(\d{2})-(\d{2})-(\d{4})/, '$3-$2-$1') // DD/MM/YYYY -> YYYY-MM-DD
        : selectedDate;

    const { 
        data: sessionsDataRaw, 
        isLoading: sessionsLoading,
        error: sessionsError 
    } = useSessionsData({
        page: 1,
        limit: 100, // Aumentar límite para asegurar que se carguen todas las sesiones del día
        enabled: !!selectedVehicleId && !!selectedDate, // Solo cargar si hay filtros seleccionados
        // ✅ IMPORTANTE: Sobrescribir fechas Y vehículo para usar solo los valores seleccionados
        additionalParams: (normalizedDate && selectedVehicleId) ? {
            startDate: normalizedDate,
            endDate: normalizedDate,
            vehicleId: selectedVehicleId // ✅ Asegurar que se envíe el vehicleId correcto
        } : undefined
    });

    const sessionsData = useMemo(() => {
        if (Array.isArray(sessionsDataRaw)) return sessionsDataRaw;
        if (sessionsDataRaw && Array.isArray((sessionsDataRaw as any).sessions)) {
            return (sessionsDataRaw as any).sessions;
        }
        
        // Log para debug
        if (process.env.NODE_ENV === 'development' && sessionsDataRaw) {
            logger.debug('⚠️ sessionsDataRaw formato no reconocido:', {
                type: typeof sessionsDataRaw,
                isArray: Array.isArray(sessionsDataRaw),
                keys: typeof sessionsDataRaw === 'object' ? Object.keys(sessionsDataRaw) : 'N/A',
                sample: JSON.stringify(sessionsDataRaw).substring(0, 200)
            });
        }
        
        return [];
    }, [sessionsDataRaw]);

    // Log para debug
    useEffect(() => {
        if (process.env.NODE_ENV === 'development') {
            logger.info('🔍 VisorOperativoPage - Estado de sesiones', {
                selectedVehicleId,
                selectedDate,
                sessionsLoading,
                sessionsError: sessionsError?.message,
                sessionsDataRawType: typeof sessionsDataRaw,
                sessionsDataCount: sessionsData.length,
                sessionsDataSample: sessionsData.slice(0, 2).map((s: any) => ({
                    id: s.id || s.sessionId,
                    vehicleId: s.vehicleId,
                    startTime: s.startTime
                }))
            });
        }
    }, [selectedVehicleId, selectedDate, sessionsLoading, sessionsError, sessionsDataRaw, sessionsData.length]);

    // Calcular sessionIds del día seleccionado
    const primarySessionIds = useMemo(() => {
        if (!selectedVehicleId || !selectedDate) {
            logger.debug('⚠️ primarySessionIds: Faltan selectedVehicleId o selectedDate', {
                selectedVehicleId,
                selectedDate
            });
            return [];
        }

        // Normalizar fecha seleccionada a formato YYYY-MM-DD
        const normalizedSelectedDate = selectedDate.includes('/') 
            ? selectedDate.split('/').reverse().join('-').replace(/(\d{2})-(\d{2})-(\d{4})/, '$3-$2-$1') // DD/MM/YYYY -> YYYY-MM-DD
            : selectedDate;

        logger.debug('🔍 Buscando sesiones', {
            selectedVehicleId,
            selectedDate,
            normalizedSelectedDate,
            sessionsDataCount: sessionsData.length,
            sessionsDataSample: sessionsData.slice(0, 3).map((s: any) => ({
                id: s.id || s.sessionId,
                vehicleId: s.vehicleId,
                startTime: s.startTime,
                dateFromStartTime: s.startTime ? new Date(s.startTime).toISOString().split('T')[0] : 'N/A'
            }))
        });

        const matchingSessions = sessionsData.filter((s: any) => {
            // Comparar vehicleId
            const vehicleMatch = s.vehicleId === selectedVehicleId;
            
            // Normalizar fecha de la sesión
            let sessionDate = '';
            if (s.startTime) {
                try {
                    sessionDate = new Date(s.startTime).toISOString().split('T')[0];
                } catch (e) {
                    logger.warn('Error parseando startTime:', s.startTime, e);
                }
            } else if (s.startDateIso) {
                sessionDate = s.startDateIso;
            } else if (s.dateKey) {
                sessionDate = s.dateKey;
            }

            const dateMatch = sessionDate === normalizedSelectedDate;

            if (process.env.NODE_ENV === 'development' && vehicleMatch && !dateMatch) {
                logger.debug('⚠️ Sesión con vehicleId match pero fecha diferente', {
                    sessionId: s.id || s.sessionId,
                    sessionDate,
                    normalizedSelectedDate,
                    startTime: s.startTime
                });
            }

            return vehicleMatch && dateMatch;
        });

        const sessionIds = matchingSessions.map((s: any) => s.id || s.sessionId).filter(Boolean);

        logger.info('✅ primarySessionIds calculados', {
            selectedVehicleId,
            selectedDate,
            normalizedSelectedDate,
            matchingSessionsCount: matchingSessions.length,
            sessionIds
        });

        return sessionIds;
    }, [sessionsData, selectedVehicleId, selectedDate]);

    // Cargar timeline para obtener datos 3D
    const { data: primaryTimelineData } = useSessionsTimeline({
        sessionIds: primarySessionIds,
        enabled: primarySessionIds.length > 0
    });

    // Calcular datos 3D desde el timeline
    const vehicle3DData = useMemo(() => {
        if (!primaryTimelineData?.timeline || primaryTimelineData.timeline.length === 0) {
            return null;
        }

        // Obtener el punto medio del timeline como referencia
        const midPoint = primaryTimelineData.timeline[Math.floor(primaryTimelineData.timeline.length / 2)];
        if (!midPoint) return null;

        // Buscar el último evento de estabilidad para obtener datos más recientes
        const lastStabilityEvent = primaryTimelineData.stabilityEvents?.[primaryTimelineData.stabilityEvents.length - 1];
        
        // Calcular roll desde aceleración lateral (simplificado)
        // roll ≈ atan(lateralAccel / g) en grados
        const lateralAccel = lastStabilityEvent?.lateralAccel ?? midPoint.stability?.lateralAccel ?? 0;
        const roll = lateralAccel !== 0 
            ? Math.atan(lateralAccel / 9.81) * (180 / Math.PI)
            : 0;

        // Calcular pitch desde aceleración longitudinal
        const longitudinalAccel = lastStabilityEvent?.longitudinalAccel ?? midPoint.stability?.longitudinalAccel ?? 0;
        const pitch = longitudinalAccel !== 0
            ? Math.atan(longitudinalAccel / 9.81) * (180 / Math.PI)
            : 0;

        // Velocidad del punto actual
        const speed = midPoint.speedKmh ?? 0;
        
        // Aceleración total (magnitud)
        const acceleration = longitudinalAccel;

        // Calcular Yaw (heading) desde la dirección del movimiento GPS
        // Usar el punto actual y el siguiente para calcular dirección
        const currentIdx = Math.floor(primaryTimelineData.timeline.length / 2);
        const nextIdx = Math.min(currentIdx + 1, primaryTimelineData.timeline.length - 1);
        const currentPoint = primaryTimelineData.timeline[currentIdx];
        const nextPoint = primaryTimelineData.timeline[nextIdx];
        
        let yaw = 0;
        if (currentPoint && nextPoint && 
            currentPoint.lat && currentPoint.lon && 
            nextPoint.lat && nextPoint.lon) {
            // Fórmula de bearing (dirección entre dos puntos GPS)
            const lat1 = currentPoint.lat * Math.PI / 180;
            const lat2 = nextPoint.lat * Math.PI / 180;
            const dLon = (nextPoint.lon - currentPoint.lon) * Math.PI / 180;
            
            const y = Math.sin(dLon) * Math.cos(lat2);
            const x = Math.cos(lat1) * Math.sin(lat2) - 
                      Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
            
            const bearing = Math.atan2(y, x) * 180 / Math.PI;
            yaw = (bearing + 360) % 360; // Normalizar a 0-360
        } else if (currentPoint?.heading !== undefined) {
            // Si el timeline ya tiene heading, usarlo
            yaw = currentPoint.heading;
        }

        return {
            roll: Math.max(-45, Math.min(45, roll)), // Limitar a ±45 grados
            pitch: Math.max(-45, Math.min(45, pitch)), // Limitar a ±45 grados
            yaw,
            speed,
            acceleration
        };
    }, [primaryTimelineData]);

    return (
        <Box sx={{ 
            minHeight: '100%',
            width: '100%',
            m: 0,
            p: 0,
            display: 'flex',
            flexDirection: 'column',
            bgcolor: 'background.default'
        }}>
            {/* Barra de filtros con botones de formación */}
            <Box sx={{ mb: 2 }}>
                <GlobalFiltersBar
                    hideEndDate={true}
                    hidePresets={true}
                    hideParks={false}
                    hidePDFButton={false}
                    position="relative"
                    singleVehicle={true}
                    showFormacionButtons={true}
                    onCompareClick={() => {
                        // Navegar a la página del comparador con parámetros si hay sesión seleccionada
                        const params = new URLSearchParams();
                        if (selectedVehicleId) {
                            params.set('vehicleIdA', selectedVehicleId);
                        }
                        if (sessionsData && sessionsData.length > 0) {
                            params.set('sessionIdA', sessionsData[0].id);
                        }
                        navigate(`/formacion/comparador?${params.toString()}`);
                    }}
                    onSaveCaseClick={() => setSaveCaseModalOpen(true)}
                />
                
                {/* ✅ NUEVO: Botón de exportación de informe avanzado */}
                {primarySessionIds.length > 0 && (
                    <Box sx={{ mt: 1, display: 'flex', justifyContent: 'flex-end', px: 2 }}>
                        <FormacionReportButton
                            type="visor"
                            sessionIds={primarySessionIds}
                            variant="outlined"
                            size="small"
                        />
                    </Box>
                )}
            </Box>

            {/* Visor operativo con timeline */}
            {selectedVehicleId && selectedDate ? (
                <Box sx={{ position: 'relative', flex: 1, display: 'flex', flexDirection: 'column' }}>
                    {/* Visor 3D flotante (arriba a la derecha) */}
                    {vehicle3DData && (
                        <Paper
                            elevation={4}
                            sx={{
                                position: 'absolute',
                                top: 16,
                                right: 16,
                                zIndex: 1000,
                                p: 2,
                                bgcolor: 'background.paper',
                                borderRadius: 2,
                                border: '1px solid',
                                borderColor: 'divider'
                            }}
                        >
                            <Typography variant="caption" fontWeight="bold" sx={{ mb: 1, display: 'block' }}>
                                Visualización 3D
                            </Typography>
                            <StabilityHUD3D
                                roll={vehicle3DData.roll}
                                pitch={vehicle3DData.pitch}
                                yaw={vehicle3DData.yaw}
                                speed={vehicle3DData.speed}
                                acceleration={vehicle3DData.acceleration}
                                size="medium"
                                showValues={true}
                                vehicleName={selectedVehicleId}
                            />
                        </Paper>
                    )}

                    {/* Timeline principal */}
                    <DualTimelineViewer
                        mode="single"
                        primaryVehicleId={selectedVehicleId}
                        primaryDate={selectedDate}
                        comparisonSessionId={null}
                        onComparisonSelect={() => {}}
                    />
                </Box>
            ) : (
                <Box sx={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'center',
                    minHeight: '400px',
                    flexDirection: 'column',
                    gap: 2
                }}>
                    <Typography variant="h6" color="text.secondary">
                        Selecciona un vehículo y una fecha
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        Usa los filtros de arriba para cargar el visor operativo
                    </Typography>
                </Box>
            )}


            {/* Modal para guardar caso de estudio */}
            <SaveCaseStudyModal
                open={saveCaseModalOpen}
                onClose={() => setSaveCaseModalOpen(false)}
                sessionData={{
                    sessionId: '',
                    vehicleId: selectedVehicleId,
                    vehicleName: '',
                    date: selectedDate,
                    events: [],
                    route: [],
                    metrics: {
                        totalDurationSeconds: 0,
                        totalDistanceKm: 0,
                        avgSpeed: 0,
                        maxSpeed: 0,
                        totalEvents: 0
                    }
                }}
            />

            {/* Modal para evaluar sesión */}
            <EvaluateSessionModal
                open={evaluateModalOpen}
                onClose={() => setEvaluateModalOpen(false)}
                sessionData={{
                    sessionId: primarySessionIds[0] || '',
                    vehicleId: selectedVehicleId,
                    vehicleName: sessionsData.find((s: any) => s.vehicleId === selectedVehicleId)?.vehicleName || selectedVehicleId,
                    date: selectedDate,
                    duration: primaryTimelineData?.officialMetrics?.totalDurationSeconds ?? 0,
                    distance: primaryTimelineData?.officialMetrics?.totalDistanceKm ?? 0,
                    avgSpeed: primaryTimelineData?.officialMetrics?.avgSpeed ?? 0,
                    maxSpeed: primaryTimelineData?.officialMetrics?.maxSpeed ?? 0,
                    eventCount: primaryTimelineData?.stabilityEvents?.length ?? 0,
                    rotativoTime: undefined
                }}
            />
        </Box>
    );
};

export default VisorOperativoPage;
