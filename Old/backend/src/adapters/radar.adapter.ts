import { EventDTO, GeofenceDTO } from '../types/telemetry';
import { logger } from '../utils/logger';
import { generateSecureId } from '../utils/secureId';

// Adapter para convertir payloads de Radar a DTOs del sistema
export class RadarAdapter {
    /**
     * Convierte webhook de Radar a EventDTO
     */
    static webhookToEventDTO(payload: unknown): EventDTO {
        try {
            const data = payload as Record<string, unknown> & {
                id?: string; timestamp?: string; created_at?: string; type?: string; severity?: string;
                organizationId?: string; vehicleId?: string; latitude?: number; longitude?: number;
                user?: { metadata?: { orgId?: string; sessionId?: string; vehicleId?: string } };
                location?: { coordinates?: [number, number] };
                geofence?: { id?: string; name?: string };
            };

            // Mapeo de tipos de eventos de Radar
            const eventTypeMap: Record<string, string> = {
                'geofence.enter': 'geofence_enter',
                'geofence.exit': 'geofence_exit',
                'geofence.violation': 'geofence_violation',
                'speed.exceeded': 'speed_exceeded',
                'hard.brake': 'hard_brake',
                'hard.acceleration': 'hard_acceleration'
            };

            // Mapeo de severidad
            const severityMap: Record<string, 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'> = {
                'low': 'LOW',
                'medium': 'MEDIUM',
                'high': 'HIGH',
                'critical': 'CRITICAL'
            };

            return {
                id: data.id || generateSecureId('radar'),
                orgId: data.user?.metadata?.orgId || data.organizationId || '',
                ts: data.timestamp || data.created_at || new Date().toISOString(),
                type: (data.type && eventTypeMap[data.type]) || data.type || 'unknown',
                severity: (data.severity && severityMap[data.severity.toLowerCase()]) || 'MEDIUM',
                sessionId: data.user?.metadata?.sessionId,
                vehicleId: data.user?.metadata?.vehicleId || data.vehicleId || '',
                lat: data.location?.coordinates?.[1] || data.latitude || 0,
                lng: data.location?.coordinates?.[0] || data.longitude || 0,
                meta: {
                    geofenceId: data.geofence?.id,
                    geofenceName: data.geofence?.name,
                    originalPayload: data
                }
            };
        } catch (error) {
            logger.error('Error convirtiendo webhook de Radar a EventDTO', { error, payload });
            throw new Error('Formato de webhook de Radar inválido');
        }
    }

    /**
     * Convierte geocerca de Radar a GeofenceDTO
     */
    static geofenceToDTO(geofence: {
        id: string;
        name?: string;
        description?: string;
        tags?: string[];
        version?: number;
        geometry?: { type?: string; coordinates?: unknown; center?: unknown; radius?: number };
    }, orgId: string): GeofenceDTO {
        try {
            return {
                id: geofence.id,
                orgId,
                name: geofence.name || geofence.description || `Geocerca ${geofence.id}`,
                provider: 'RADAR',
                type: geofence.geometry?.type === 'Circle' ? 'CIRCLE' : 'POLYGON',
                geometry: {
                    type: (geofence.geometry?.type || 'Polygon') as 'Polygon' | 'Circle',
                    coordinates: geofence.geometry?.coordinates as [number, number][][] | undefined,
                    center: geofence.geometry?.center as { latitude: number; longitude: number } | undefined,
                    radius: geofence.geometry?.radius
                },
                tags: geofence.tags || [],
                version: geofence.version || 1
            };
        } catch (error) {
            logger.error('Error convirtiendo geocerca de Radar a DTO', { error, geofence });
            throw new Error('Formato de geocerca de Radar inválido');
        }
    }

    /**
     * Convierte lista de geocercas de Radar
     */
    static geofencesToDTOs(geofences: Parameters<typeof RadarAdapter.geofenceToDTO>[0][], orgId: string): GeofenceDTO[] {
        return geofences
            .map(geofence => {
                try {
                    return this.geofenceToDTO(geofence, orgId);
                } catch (error) {
                    logger.warn('Geocerca omitida por error de conversión', { error, geofence });
                    return null;
                }
            })
            .filter((dto): dto is GeofenceDTO => dto !== null);
    }

    /**
     * Valida si un payload de webhook es válido
     */
    static isValidWebhookPayload(payload: unknown): boolean {
        try {
            const data = payload as Record<string, unknown>;
            return !!(
                data &&
                (data.id || data.timestamp) &&
                ((data.location as Record<string, unknown> | undefined)?.coordinates || data.latitude) &&
                (data.type || data.event_type)
            );
        } catch {
            return false;
        }
    }
}
