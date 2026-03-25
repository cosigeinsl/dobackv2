import { useEffect, useState } from 'react';
import { STABILITY_ENDPOINTS } from '../config/api';
import { apiService } from '../services/api';
import { StabilityEvent } from '../types/stability';
import { logger } from '../utils/logger';

/** Raw event shape from /stability/sessions/:id/events */
interface RawSessionEvent {
    id?: string;
    timestamp?: string;
    triggeredAt?: string;
    type?: string;
    level?: string;
    lat?: number;
    latitude?: number;
    lon?: number;
    longitude?: number;
    tipos?: string[];
    valores?: Record<string, number>;
    can?: unknown;
    perc?: number;
    value?: number;
}

/**
 * Hook para obtener eventos de una sesión específica
 * NOTA: Este hook ahora obtiene eventos por sesión, no por vehículo
 */
export const useVehicleEvents = (vehicleId: string | null, sessionId: string | null) => {
    const [events, setEvents] = useState<StabilityEvent[]>([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        const fetchEvents = async () => {
            // Solo obtener eventos si hay una sesión seleccionada
            if (!sessionId) {
                setEvents([]);
                return;
            }

            setLoading(true);
            try {
                // Usar el endpoint correcto que filtra por sesión
                const response = await apiService.get<{ success: boolean; data: RawSessionEvent[] } | RawSessionEvent[]>(STABILITY_ENDPOINTS.SESSION_EVENTS(sessionId));

                let eventsArr: RawSessionEvent[] = [];

                if (!Array.isArray(response.data) && response.data.success && Array.isArray(response.data.data)) {
                    eventsArr = response.data.data;
                } else if (Array.isArray(response.data)) {
                    eventsArr = response.data;
                }

                logger.info('Eventos de sesión cargados', {
                    sessionId,
                    vehicleId,
                    eventCount: eventsArr.length
                });

                // Mapear eventos al formato esperado (StabilityEventDTO)
                const mapped: StabilityEvent[] = eventsArr.map(ev => ({
                    id: ev.id || `${ev.timestamp}-${ev.lat}-${ev.lon}`,
                    sessionId: sessionId ?? '',
                    type: (ev.type as StabilityEvent['type']) || 'lateral_instability',
                    severity: (ev.level as StabilityEvent['severity']) || 'medium',
                    duration: 0,
                    maxAcceleration: 0,
                    timestamp: ev.timestamp || ev.triggeredAt || new Date().toISOString(),
                    location: { lat: ev.lat ?? ev.latitude ?? 0, lng: ev.lon ?? ev.longitude ?? 0 },
                    metadata: { tipos: ev.tipos || [ev.type || 'unknown'], valores: ev.valores || { value: ev.value ?? 0 }, can: ev.can, level: ev.level, perc: ev.perc }
                }));

                setEvents(mapped);
            } catch (err) {
                logger.error('Error cargando eventos de sesión', {
                    error: err,
                    sessionId,
                    vehicleId
                });
                setEvents([]);
            } finally {
                setLoading(false);
            }
        };

        fetchEvents();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- vehicleId omitted; sessionId primary
    }, [sessionId]); // Solo depender de sessionId, no de vehicleId

    return { events, loading };
}; 