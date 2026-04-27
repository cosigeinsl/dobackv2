import React, { useMemo } from 'react';
import { useGeocoding } from '../hooks/useGeocoding';
import { logger } from '../utils/logger';

/** Forma conocida del objeto details que puede venir como string JSON o como objeto ya parseado */
interface EventDetails {
    velocity?: number;
    si?: number;
    valores?: {
        velocity?: number;
        si?: number;
    };
    can?: {
        vehicleSpeed?: number;
    };
}

interface StabilityEvent {
    id: string | number;
    lat?: number;
    lng?: number;
    speed?: number | null;
    /** Puede venir como string JSON o ya parseado */
    details?: string | EventDetails;
    si?: number | null;
    severity?: string;
    timestamp: string | number | Date;
    type: string;
    vehicleName?: string;
    vehicleId?: string;
    category?: string;
    rotativoState?: number;
    rotativo?: boolean;
}

interface StabilityEventPopupProps {
    event: StabilityEvent;
}

const StabilityEventPopup: React.FC<StabilityEventPopupProps> = ({ event }): React.ReactElement | null => {
    
    // Memoizar las coordenadas para evitar re-renderizados innecesarios
    const coords = useMemo(() => ({
        lat: event?.lat || 0,
        lng: event?.lng || 0
    }), [event?.lat, event?.lng]);

    const { address, loading: geocodingLoading } = useGeocoding(coords.lat, coords.lng, {
        fallbackToCoords: true
    });

    // ✅ Obtener velocidad desde diferentes fuentes
    const getEventSpeed = (): number | null => {
        let speed: number | null = null;
        
        // 1. Intentar desde event.speed (directo) - puede venir del backend ya procesado
        // ✅ Si speed es 0, tratarlo como null para buscar en otras fuentes
        if (event.speed !== undefined && event.speed !== null && event.speed > 0) {
            const speedVal = Number(event.speed);
            if (Number.isFinite(speedVal) && speedVal > 0) {
                speed = speedVal;
            }
        }
        
        // 2. Intentar desde details (parsear si viene como string o es undefined)
        let details = event.details;
        if (!details) {
            // Si details es undefined, intentar como objeto vacío
            details = {};
        } else if (typeof details === 'string') {
            try {
                details = JSON.parse(details);
            } catch (e) {
                details = {};
            }
        }
        
        // Intentar desde details.velocity o details.valores.velocity
        if ((speed === null || speed === 0) && details && typeof details === 'object') {
            const detailsObj = details as EventDetails;
            
            // Intentar desde details.velocity directamente
            if (detailsObj.velocity !== undefined && detailsObj.velocity !== null) {
                const velocityVal = Number(detailsObj.velocity);
                if (Number.isFinite(velocityVal) && velocityVal > 0) {
                    speed = velocityVal;
                }
            }
            
            // Intentar desde details.valores.velocity
            if ((speed === null || speed === 0) && detailsObj.valores?.velocity !== undefined && detailsObj.valores?.velocity !== null) {
                const velocityVal = Number(detailsObj.valores.velocity);
                if (Number.isFinite(velocityVal) && velocityVal > 0) {
                    speed = velocityVal;
                }
            }
            
            // Intentar desde details.can.vehicleSpeed
            if ((speed === null || speed === 0) && detailsObj.can?.vehicleSpeed !== undefined && detailsObj.can?.vehicleSpeed !== null) {
                const vehicleSpeedVal = Number(detailsObj.can.vehicleSpeed);
                if (Number.isFinite(vehicleSpeedVal) && vehicleSpeedVal > 0) {
                    speed = vehicleSpeedVal;
                }
            }
        }
        
        // ✅ Si la velocidad es < 100, puede estar en m/s, convertir a km/h
        if (speed !== null && speed > 0 && speed < 100) {
            speed = speed * 3.6;
        }
        
        // ✅ Logging temporal para depuración
        if (speed === null || speed === 0) {
            logger.debug('🔍 No se encontró velocidad en evento', {
                eventId: event.id,
                eventSpeed: event.speed,
                details: event.details,
                detailsVelocity: (event.details as EventDetails)?.velocity,
                detallesValoresVelocity: (event.details as EventDetails)?.valores?.velocity,
                detailsCanVehicleSpeed: (event.details as EventDetails)?.can?.vehicleSpeed
            });
        }
        
        // ✅ Validar velocidad
        if (speed !== null && (!Number.isFinite(speed) || speed < 0 || speed > 200)) {
            return null;
        }
        
        // ✅ Si la velocidad es muy pequeña (< 1 km/h), considerar como no disponible
        if (speed !== null && speed < 1) {
            return null;
        }
        
        return speed;
    };

    // ✅ Obtener SI desde diferentes fuentes
    const getEventSI = (): number | null => {
        let si: number | null = null;
        if (event.si !== undefined && event.si !== null) {
            si = Number(event.si);
        } else if (event.details) {
            const details = event.details as EventDetails;
            if (details.si !== undefined && details.si !== null) {
                si = Number(details.si);
            } else if (details.valores?.si !== undefined && details.valores?.si !== null) {
                si = Number(details.valores.si);
            }
        }
        if (si !== null && !Number.isFinite(si)) {
            return null;
        }
        return si;
    };

    const getSeverityColor = (severity: string): string => {
        switch (severity?.toLowerCase()) {
            case 'grave':
            case 'critical':
                return '#EF4444'; // Rojo
            case 'moderada':
            case 'high':
                return '#F97316'; // Naranja
            case 'leve':
            case 'low':
                return '#F59E0B'; // Amarillo
            default:
                return '#9CA3AF'; // Gris
        }
    };

    const getEventTypeText = (type: string): string => {
        if (!type) return 'Evento Desconocido';
        const typeMap: Record<string, string> = {
            'rollover_risk': 'Riesgo de Vuelco',
            'rollover_imminent': 'Vuelco Inminente',
            'dangerous_drift': 'Deriva Peligrosa',
            'abrupt_maneuver': 'Maniobra Brusca',
            'speed_violation': 'Exceso de Velocidad',
            'inestabilidad': 'Inestabilidad'
        };
        return typeMap[type] || type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    };

    const speed = getEventSpeed();
    const si = getEventSI();
    const siPercent = si !== null ? (si > 1 ? si : si * 100) : null;
    const severityColor = getSeverityColor(event.severity || 'leve');
    
    // Memoizar la ubicación para evitar re-renderizados
    const displayLocation = useMemo(() => {
        return geocodingLoading ? 'Cargando dirección...' : (address || `${event.lat?.toFixed(4)}, ${event.lng?.toFixed(4)}`);
    }, [geocodingLoading, address, event.lat, event.lng]);

    // ✅ Obtener rotativo
    const rotativoState = event.rotativoState ?? (event.rotativo === true ? 1 : 0);
    const rotativoOn = rotativoState === 1 || rotativoState === 2 || rotativoState === 5;

    return (
        <div style={{
            fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
            maxWidth: '320px',
            background: 'white',
            borderRadius: '12px',
            overflow: 'hidden',
            boxShadow: '0 8px 32px rgba(0,0,0,0.15)'
        }}>
            {/* Header - igual que velocidad */}
            <div style={{
                background: `linear-gradient(135deg, ${severityColor}, ${severityColor}dd)`,
                color: 'white',
                padding: '12px 16px',
                textAlign: 'center',
                fontWeight: 'bold',
                fontSize: '16px',
                textShadow: '0 2px 4px rgba(0,0,0,0.3)'
            }}>
                🚨 {getEventTypeText(event.type)}
            </div>

            {/* Severidad */}
            <div style={{
                padding: '8px 16px',
                textAlign: 'center',
                fontWeight: 'bold',
                fontSize: '12px',
                color: severityColor,
                background: event.severity === 'grave' ? '#ffebee' :
                    event.severity === 'moderada' ? '#fff3e0' : '#fef3c7',
                borderBottom: '1px solid #eee'
            }}>
                Clasificación: {event.severity?.toUpperCase() || 'LEVE'}
            </div>

            {/* Ubicación */}
            <div style={{
                padding: '8px 16px',
                textAlign: 'center',
                color: '#374151',
                fontSize: '12px',
                fontWeight: '500',
                borderBottom: '1px solid #eee',
                background: '#f8fafc'
            }}>
                📍 {displayLocation}
            </div>

            {/* Hora */}
            <div style={{
                padding: '6px 16px',
                textAlign: 'center',
                color: '#666',
                fontSize: '11px',
                borderBottom: '1px solid #eee'
            }}>
                🕐 {new Date(event.timestamp).toLocaleString('es-ES')}
            </div>

            {/* Datos técnicos en grid */}
            <div style={{
                padding: '12px 16px',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '8px'
            }}>
                {/* Velocidad */}
                {speed !== null && (
                    <div style={{
                        padding: '6px 10px',
                        borderRadius: '6px',
                        textAlign: 'center',
                        background: '#e3f2fd',
                        border: '2px solid #2196f3'
                    }}>
                        <div style={{ fontSize: '10px', color: '#666', marginBottom: '3px' }}>VELOCIDAD</div>
                        <div style={{
                            fontSize: '16px',
                            fontWeight: 'bold',
                            color: '#1976d2'
                        }}>
                            {speed.toFixed(1)} km/h
                        </div>
                    </div>
                )}

                {/* Rotativo */}
                <div style={{
                    padding: '6px 10px',
                    borderRadius: '6px',
                    textAlign: 'center',
                    background: rotativoOn ? '#ffebee' : '#e8f5e8',
                    border: `2px solid ${rotativoOn ? '#f44336' : '#4caf50'}`
                }}>
                    <div style={{ fontSize: '10px', color: '#666', marginBottom: '3px' }}>ROTATIVO</div>
                    <div style={{
                        fontSize: '14px',
                        fontWeight: 'bold',
                        color: rotativoOn ? '#d32f2f' : '#388e3c'
                    }}>
                        {rotativoState === 1 ? '🔴 ENCENDIDO' :
                         rotativoState === 2 ? '🟢 CLAVE 2' :
                         rotativoState === 5 ? '🟣 CLAVE 5' :
                         '⚪ APAGADO'}
                    </div>
                </div>

                {/* Índice de Estabilidad (SI) */}
                {siPercent !== null && (
                    <div style={{
                        padding: '6px 10px',
                        borderRadius: '6px',
                        textAlign: 'center',
                        background: siPercent < 30 ? '#ffebee' : siPercent < 50 ? '#fff3e0' : '#e8f5e9',
                        border: `2px solid ${siPercent < 30 ? '#f44336' : siPercent < 50 ? '#ff9800' : '#4caf50'}`,
                        gridColumn: speed !== null ? 'span 2' : 'span 1'
                    }}>
                        <div style={{ fontSize: '10px', color: '#666', marginBottom: '3px' }}>ÍNDICE ESTABILIDAD (SI)</div>
                        <div style={{
                            fontSize: '18px',
                            fontWeight: 'bold',
                            color: siPercent < 30 ? '#d32f2f' : siPercent < 50 ? '#f57c00' : '#388e3c'
                        }}>
                            {siPercent.toFixed(1)}%
                        </div>
                        <div style={{ fontSize: '9px', color: '#888', marginTop: '2px' }}>
                            {siPercent < 30 ? '🔴 Riesgo Crítico' : siPercent < 50 ? '🟠 Riesgo Moderado' : '🟢 Estabilidad Aceptable'}
                        </div>
                    </div>
                )}
            </div>

            {/* Info adicional - igual que velocidad */}
            <div style={{
                padding: '8px 16px',
                background: '#f8fafc',
                borderTop: '1px solid #eee',
                fontSize: '11px',
                color: '#475569'
            }}>
                <div style={{ marginBottom: '4px' }}>
                    📍 <strong>Vehículo:</strong> {event.vehicleName || event.vehicleId || 'Desconocido'}
                </div>
                {event.category && (
                    <div style={{ marginBottom: '4px' }}>
                        📝 <strong>Categoría:</strong> {event.category}
                    </div>
                )}
            </div>

            {/* Coordenadas - igual que velocidad */}
            <div style={{
                padding: '6px 16px',
                background: '#f1f5f9',
                fontSize: '10px',
                color: '#64748b',
                textAlign: 'center'
            }}>
                📍 {event.lat?.toFixed(6)}, {event.lng?.toFixed(6)}
            </div>
        </div>
    );
};

export default StabilityEventPopup as React.FC<StabilityEventPopupProps>;

