import { useQuery, useQueryClient } from '@tanstack/react-query';
import { STABILITY_ENDPOINTS } from '../config/api';
import { api } from '../services/api';
import { StabilityEvent } from '../types/stability';
import { logger } from '../utils/logger';

interface _GPSPoint {
    timestamp: string;
    latitude: number;
    longitude: number;
    speed?: number;
}

interface _CANPoint {
    timestamp: string;
    engineRPM: number;
    vehicleSpeed: number;
    rotativo: boolean;
}

export type StabilityLevel = 'critical' | 'danger' | 'moderate';

export interface StabilityIndexEvent extends StabilityEvent {
    level: StabilityLevel;
    perc: number; // índice de estabilidad en porcentaje (0-100)
    lat?: number;
    lon?: number;
    tipos?: string[];
    valores?: Record<string, number>;
    can?: { engineRPM?: number; vehicleSpeed?: number; rotativo?: boolean };
    vehicleId?: string;
    parkId?: string;
}

/** Raw event shape returned by the backend /stability/sessions/:id/events endpoint */
interface RawStabilityEventBackend {
    id: string;
    timestamp: string;
    type: string;
    severity: string;
    value?: number;
    location?: { lat: number; lng: number };
}

interface EventFilters {
    speedFilter?: 'all' | '40' | '60' | '80' | '100' | '120' | '140';
    rpmFilter?: 'all' | '1500' | '2000' | '2500';
    rotativoOnly?: boolean;
    selectedTypes?: string[];
}

interface RawStabilitySessionEvent {
    id: string;
    timestamp: string;
    type?: string;
    severity?: string;
    value?: number;
    location?: { lat?: number; lng?: number };
}

/** Respuesta de GET /api/stability/sessions/:id/events */
interface StabilityEventsApiBody {
    success?: boolean;
    data?: RawStabilitySessionEvent[];
}

function apiSeverityToLevel(sev: string | undefined): StabilityLevel {
    const s = (sev ?? '').toLowerCase();
    if (s.includes('critical') || s.includes('grave') || s === 'high') return 'critical';
    if (s.includes('danger') || s === 'medium') return 'danger';
    return 'moderate';
}

/**
 * Obtiene eventos de estabilidad de la base de datos con filtros aplicados
 */
export const useStabilityIndexEvents = (
    sessionId: string | null,
    filters?: EventFilters
) => {
    const queryClient = useQueryClient();

    const queryKey = ['stability-events', sessionId, filters];

    const { data: events = [], isLoading, error } = useQuery({
        queryKey,
        queryFn: async (): Promise<StabilityIndexEvent[]> => {
            if (!sessionId) return [];

            // Construir query params
            const params = new URLSearchParams();
            if (filters?.speedFilter && filters.speedFilter !== 'all') {
                params.append('speedFilter', filters.speedFilter);
            }
            if (filters?.rpmFilter && filters.rpmFilter !== 'all') {
                params.append('rpmFilter', filters.rpmFilter);
            }
            if (filters?.rotativoOnly) {
                params.append('rotativoOnly', 'true');
            }
            if (filters?.selectedTypes && filters.selectedTypes.length > 0) {
                params.append('selectedTypes', filters.selectedTypes.join(','));
            }

            const response = await api.get(`${STABILITY_ENDPOINTS.SESSION_EVENTS(sessionId)}?${params.toString()}`);
            const body = response.data as StabilityEventsApiBody;

            if (body.success) {
                // Convertir eventos del backend al formato del frontend
                const events: RawStabilitySessionEvent[] = Array.isArray(body.data) ? body.data : [];
                const convertedEvents: StabilityIndexEvent[] = events.map((event) => ({
                    id: event.id,
                    lat: event.location?.lat || 0,
                    lon: event.location?.lng || 0,
                    timestamp: event.timestamp,
                    level: apiSeverityToLevel(event.severity),
                    perc: event.value ?? 0,
                    tipos: event.type ? [event.type] : [],
                    valores: event.type ? { [event.type]: event.value ?? 0 } : {},
                    // TODO: type properly — backend should return real CAN data per event
                    can: undefined
                }));

                // Logging detallado para debug
                if (convertedEvents.length > 0) {
                    const sampleEvent = convertedEvents[0];
                    logger.info('Muestra de evento convertido:', {
                        hasCanData: !!sampleEvent.can,
                        canData: sampleEvent.can,
                        canEngineRPM: sampleEvent.can?.engineRPM,
                        canVehicleSpeed: sampleEvent.can?.vehicleSpeed,
                        canRotativo: sampleEvent.can?.rotativo
                    });
                }

                logger.info('Eventos de estabilidad cargados desde BBDD', {
                    total: convertedEvents.length,
                    sessionId,
                    filters
                });

                return convertedEvents;
            } else {
                throw new Error('Error en respuesta del servidor');
            }
        },
        enabled: !!sessionId,
        staleTime: 30000, // 30 segundos
        refetchOnWindowFocus: false
    });

    // Función para invalidar la caché cuando se procesen nuevos eventos
    const invalidateEvents = () => {
        queryClient.invalidateQueries({ queryKey: ['stability-events', sessionId] });
    };

    return {
        events,
        loading: isLoading,
        error: error?.message || null,
        invalidateEvents
    };
}; 