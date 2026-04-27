import React, { useMemo } from 'react';
import { useGeocoding } from '../hooks/useGeocoding';
import { logger as _logger } from '../utils/logger';

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function readSpeedFromDetails(details: Record<string, unknown>): number | null {
    if ('velocity' in details && details.velocity !== undefined && details.velocity !== null) {
        const n = Number(details.velocity);
        if (Number.isFinite(n)) return n;
    }
    const can = details.can;
    if (isRecord(can) && can.vehicleSpeed !== undefined && can.vehicleSpeed !== null) {
        const n = Number(can.vehicleSpeed);
        if (Number.isFinite(n)) return n;
    }
    return null;
}

function readSiFromDetails(details: Record<string, unknown>): number | null {
    if ('si' in details && details.si !== undefined && details.si !== null) {
        const n = Number(details.si);
        if (Number.isFinite(n)) return n;
    }
    const valores = details.valores;
    if (isRecord(valores) && valores.si !== undefined && valores.si !== null) {
        const n = Number(valores.si);
        if (Number.isFinite(n)) return n;
    }
    return null;
}

export interface StabilityEventDetail {
    id: string;
    type: string;
    severity: string;
    timestamp: string;
    lat: number;
    lng: number;
    vehicleName?: string;
    vehicleId?: string;
    /** Payload API / estabilidad (estructura variable). */
    details?: Record<string, unknown>;
    speed?: number;
    speedLimit?: number;
    speedExcess?: number;
    speedViolationType?: 'grave' | 'moderada' | 'leve' | null;
    hasSpeedViolation?: boolean;
    si?: number;
    roll?: number;
    ay?: number;
    gx?: number;
    gy?: number;
    gz?: number;
    ax?: number;
    az?: number;
    rotativoState?: number;
    category?: string;
    categoryDescription?: string;
}

interface StabilityEventDetailModalProps {
    open: boolean;
    onClose: () => void;
    event: StabilityEventDetail | null;
}

const StabilityEventDetailModal: React.FC<StabilityEventDetailModalProps> = ({
    open,
    onClose,
    event
}) => {
    const coords = useMemo(() => ({
        lat: event?.lat || 0,
        lng: event?.lng || 0
    }), [event?.lat, event?.lng]);

    const { address, loading: geocodingLoading } = useGeocoding(
        coords.lat,
        coords.lng,
        { fallbackToCoords: true }
    );

    const displayLocation = useMemo(() => {
        return geocodingLoading ? 'Cargando dirección...' : (address || `${event?.lat?.toFixed(4) ?? '0'}, ${event?.lng?.toFixed(4) ?? '0'}`);
    }, [geocodingLoading, address, event?.lat, event?.lng]);

    if (!event || !open) return null;

    // ✅ Obtener velocidad desde diferentes fuentes
    const getEventSpeed = (): number | null => {
        let speed: number | null = null;
        if (event.speed !== undefined && event.speed !== null) {
            speed = Number(event.speed);
        }
        if ((speed === null || speed === 0) && event.details && isRecord(event.details)) {
            const fromDetails = readSpeedFromDetails(event.details);
            if (fromDetails !== null) {
                speed = fromDetails;
            }
        }
        // ✅ Si la velocidad es < 100, puede estar en m/s, convertir a km/h
        if (speed !== null && speed < 100) {
            speed = speed * 3.6;
        }
        if (speed !== null && (!Number.isFinite(speed) || speed < 0 || speed > 200)) {
            return null;
        }
        return speed;
    };

    // ✅ Obtener SI desde diferentes fuentes
    const getEventSI = (): number | null => {
        let si: number | null = null;
        if (event.si !== undefined && event.si !== null) {
            si = Number(event.si);
        } else if (event.details && isRecord(event.details)) {
            si = readSiFromDetails(event.details);
        }
        if (si !== null && !Number.isFinite(si)) {
            return null;
        }
        return si;
    };

    // ✅ Obtener otros valores desde details
    const getDetailValue = (key: string): number | null => {
        if (!event.details || !isRecord(event.details)) return null;
        const details = event.details;
        const direct = details[key];
        const valores = details.valores;
        const nested =
            isRecord(valores) && key in valores ? valores[key] : undefined;
        const value = direct ?? nested;
        if (value !== undefined && value !== null) {
            const num = Number(value);
            if (Number.isFinite(num)) return num;
        }
        return null;
    };

    const speed = getEventSpeed();
    const si = getEventSI();
    const roll = event.roll ?? getDetailValue('roll');
    const ay = event.ay ?? getDetailValue('ay');
    const gx = event.gx ?? getDetailValue('gx');
    const gy = event.gy ?? getDetailValue('gy');
    const gz = event.gz ?? getDetailValue('gz');
    const ax = event.ax ?? getDetailValue('ax');
    const az = event.az ?? getDetailValue('az');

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

    const _getEventTypeText = (type: string): string => {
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

    const formatTimestamp = (timestamp: string): string => {
        try {
            return new Date(timestamp).toLocaleString('es-ES', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
            });
        } catch {
            return timestamp;
        }
    };

    const severityColor = getSeverityColor(event.severity);
    const siPercent = si !== null ? (si > 1 ? si : si * 100) : null;

    return (
        <div
            style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: 'rgba(0,0,0,0.5)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 10000,
                padding: '20px'
            }}
            onClick={onClose}
        >
            <div
                style={{
                    fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
                    maxWidth: '500px',
                    width: '100%',
                    maxHeight: '90vh',
                    background: 'white',
                    borderRadius: '12px',
                    overflow: 'hidden',
                    boxShadow: '0 8px 32px rgba(0,0,0,0.15)',
                    overflowY: 'auto'
                }}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header - igual que velocidad */}
                <div style={{
                    background: `linear-gradient(135deg, ${severityColor}, ${severityColor}dd)`,
                    color: 'white',
                    padding: '16px 20px',
                    textAlign: 'center',
                    fontWeight: 'bold',
                    fontSize: '18px',
                    textShadow: '0 2px 4px rgba(0,0,0,0.3)',
                    position: 'relative'
                }}>
                    🚨 Evento de Estabilidad
                    <button
                        onClick={onClose}
                        style={{
                            position: 'absolute',
                            top: '8px',
                            right: '8px',
                            background: 'rgba(255,255,255,0.2)',
                            border: 'none',
                            borderRadius: '50%',
                            width: '32px',
                            height: '32px',
                            color: 'white',
                            cursor: 'pointer',
                            fontSize: '20px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                        }}
                    >
                        ×
                    </button>
                </div>

                {/* Severidad */}
                <div style={{
                    padding: '12px 20px',
                    textAlign: 'center',
                    fontWeight: 'bold',
                    fontSize: '14px',
                    color: severityColor,
                    background: event.severity === 'grave' ? '#ffebee' :
                        event.severity === 'moderada' ? '#fff3e0' : '#fef3c7',
                    borderBottom: '1px solid #eee'
                }}>
                    Clasificación: {event.severity?.toUpperCase() || 'DESCONOCIDA'}
                </div>

                {/* Ubicación */}
                <div style={{
                    padding: '12px 20px',
                    textAlign: 'center',
                    color: '#374151',
                    fontSize: '14px',
                    fontWeight: '500',
                    borderBottom: '1px solid #eee',
                    background: '#f8fafc'
                }}>
                    📍 {displayLocation}
                </div>

                {/* Hora */}
                <div style={{
                    padding: '8px 20px',
                    textAlign: 'center',
                    color: '#666',
                    fontSize: '13px',
                    borderBottom: '1px solid #eee'
                }}>
                    🕐 {formatTimestamp(event.timestamp)}
                </div>

                {/* Datos técnicos en grid - igual que velocidad */}
                <div style={{
                    padding: '16px 20px',
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '12px'
                }}>
                    {/* Velocidad */}
                    {speed !== null && speed > 0 && (
                        <div style={{
                            padding: '8px 12px',
                            borderRadius: '8px',
                            textAlign: 'center',
                            background: '#ffebee',
                            border: '2px solid #f44336'
                        }}>
                            <div style={{ fontSize: '11px', color: '#666', marginBottom: '4px' }}>VELOCIDAD</div>
                            <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#d32f2f' }}>
                                {speed.toFixed(1)} km/h
                            </div>
                        </div>
                    )}

                    {/* Límite */}
                    {event.speedLimit && event.speedLimit > 0 && (
                        <div style={{
                            padding: '8px 12px',
                            borderRadius: '8px',
                            textAlign: 'center',
                            background: '#f5f5f5',
                            border: '2px solid #e0e0e0'
                        }}>
                            <div style={{ fontSize: '11px', color: '#666', marginBottom: '4px' }}>LÍMITE DGT</div>
                            <div style={{ fontSize: '16px', fontWeight: 'bold', color: '#666' }}>
                                {event.speedLimit} km/h
                            </div>
                        </div>
                    )}

                    {/* Exceso */}
                    {event.speedExcess && event.speedExcess > 0 && (
                        <div style={{
                            padding: '8px 12px',
                            borderRadius: '8px',
                            textAlign: 'center',
                            background: '#fff3e0',
                            border: '2px solid #ff9800',
                            gridColumn: 'span 2'
                        }}>
                            <div style={{ fontSize: '11px', color: '#666', marginBottom: '4px' }}>EXCESO</div>
                            <div style={{ fontSize: '20px', fontWeight: 'bold', color: '#f57c00' }}>
                                +{event.speedExcess.toFixed(1)} km/h
                            </div>
                            {event.speedViolationType && (
                                <div style={{ fontSize: '10px', color: '#888', marginTop: '4px' }}>
                                    Tipo: {event.speedViolationType.toUpperCase()}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Índice de Estabilidad (SI) */}
                    {siPercent !== null && (
                        <div style={{
                            padding: '8px 12px',
                            borderRadius: '8px',
                            textAlign: 'center',
                            background: siPercent < 30 ? '#ffebee' : siPercent < 50 ? '#fff3e0' : '#e8f5e9',
                            border: `2px solid ${siPercent < 30 ? '#f44336' : siPercent < 50 ? '#ff9800' : '#4caf50'}`,
                            gridColumn: speed !== null && speed > 0 && event.speedLimit && event.speedLimit > 0 && event.speedExcess && event.speedExcess > 0 ? 'span 2' : 'span 2'
                        }}>
                            <div style={{ fontSize: '11px', color: '#666', marginBottom: '4px' }}>ÍNDICE ESTABILIDAD (SI)</div>
                            <div style={{ fontSize: '20px', fontWeight: 'bold', color: siPercent < 30 ? '#d32f2f' : siPercent < 50 ? '#f57c00' : '#388e3c' }}>
                                {siPercent.toFixed(1)}%
                            </div>
                            <div style={{ fontSize: '10px', color: '#888', marginTop: '4px' }}>
                                {siPercent < 30 ? '🔴 Riesgo Crítico' : siPercent < 50 ? '🟠 Riesgo Moderado' : '🟢 Estabilidad Aceptable'}
                            </div>
                        </div>
                    )}
                </div>

                {/* Datos de estabilidad */}
                {(roll !== null || ay !== null || gx !== null || gy !== null || gz !== null || ax !== null || az !== null) && (
                    <div style={{
                        padding: '16px 20px',
                        borderTop: '1px solid #eee',
                        borderBottom: '1px solid #eee',
                        background: '#f8fafc'
                    }}>
                        <div style={{
                            fontSize: '12px',
                            fontWeight: 'bold',
                            color: '#475569',
                            marginBottom: '12px',
                            textAlign: 'center'
                        }}>
                            📐 DATOS DE ESTABILIDAD
                        </div>
                        <div style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))',
                            gap: '8px'
                        }}>
                            {roll !== null && (
                                <div style={{
                                    padding: '8px',
                                    borderRadius: '6px',
                                    background: 'white',
                                    textAlign: 'center',
                                    border: '1px solid #e0e0e0'
                                }}>
                                    <div style={{ fontSize: '10px', color: '#666', marginBottom: '4px' }}>Roll</div>
                                    <div style={{ fontSize: '14px', fontWeight: 'bold' }}>{roll.toFixed(2)}°</div>
                                </div>
                            )}
                            {ay !== null && (
                                <div style={{
                                    padding: '8px',
                                    borderRadius: '6px',
                                    background: 'white',
                                    textAlign: 'center',
                                    border: '1px solid #e0e0e0'
                                }}>
                                    <div style={{ fontSize: '10px', color: '#666', marginBottom: '4px' }}>Ay</div>
                                    <div style={{ fontSize: '14px', fontWeight: 'bold' }}>{ay.toFixed(2)} m/s²</div>
                                </div>
                            )}
                            {gx !== null && (
                                <div style={{
                                    padding: '8px',
                                    borderRadius: '6px',
                                    background: 'white',
                                    textAlign: 'center',
                                    border: '1px solid #e0e0e0'
                                }}>
                                    <div style={{ fontSize: '10px', color: '#666', marginBottom: '4px' }}>Gx</div>
                                    <div style={{ fontSize: '14px', fontWeight: 'bold' }}>{gx.toFixed(2)}</div>
                                </div>
                            )}
                            {gy !== null && (
                                <div style={{
                                    padding: '8px',
                                    borderRadius: '6px',
                                    background: 'white',
                                    textAlign: 'center',
                                    border: '1px solid #e0e0e0'
                                }}>
                                    <div style={{ fontSize: '10px', color: '#666', marginBottom: '4px' }}>Gy</div>
                                    <div style={{ fontSize: '14px', fontWeight: 'bold' }}>{gy.toFixed(2)}</div>
                                </div>
                            )}
                            {gz !== null && (
                                <div style={{
                                    padding: '8px',
                                    borderRadius: '6px',
                                    background: 'white',
                                    textAlign: 'center',
                                    border: '1px solid #e0e0e0'
                                }}>
                                    <div style={{ fontSize: '10px', color: '#666', marginBottom: '4px' }}>Gz</div>
                                    <div style={{ fontSize: '14px', fontWeight: 'bold' }}>{gz.toFixed(2)}</div>
                                </div>
                            )}
                            {ax !== null && (
                                <div style={{
                                    padding: '8px',
                                    borderRadius: '6px',
                                    background: 'white',
                                    textAlign: 'center',
                                    border: '1px solid #e0e0e0'
                                }}>
                                    <div style={{ fontSize: '10px', color: '#666', marginBottom: '4px' }}>Ax</div>
                                    <div style={{ fontSize: '14px', fontWeight: 'bold' }}>{ax.toFixed(2)} m/s²</div>
                                </div>
                            )}
                            {az !== null && (
                                <div style={{
                                    padding: '8px',
                                    borderRadius: '6px',
                                    background: 'white',
                                    textAlign: 'center',
                                    border: '1px solid #e0e0e0'
                                }}>
                                    <div style={{ fontSize: '10px', color: '#666', marginBottom: '4px' }}>Az</div>
                                    <div style={{ fontSize: '14px', fontWeight: 'bold' }}>{az.toFixed(2)} m/s²</div>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Info adicional - igual que velocidad */}
                <div style={{
                    padding: '12px 20px',
                    background: '#f8fafc',
                    borderTop: '1px solid #eee',
                    fontSize: '12px',
                    color: '#475569'
                }}>
                    <div style={{ marginBottom: '6px' }}>
                        📍 <strong>Vehículo:</strong> {event.vehicleName || event.vehicleId || 'Desconocido'}
                    </div>
                    {event.rotativoState !== undefined && event.rotativoState !== null && (
                        <div style={{ marginBottom: '6px' }}>
                            🚨 <strong>Rotativo:</strong> {
                                event.rotativoState === 1 ? '🔴 Encendido' :
                                event.rotativoState === 2 ? '🟢 Clave 2' :
                                event.rotativoState === 5 ? '🟣 Clave 5' :
                                '⚪ Apagado'
                            }
                        </div>
                    )}
                    {event.category && (
                        <div style={{ marginBottom: '6px' }}>
                            📝 <strong>Categoría:</strong> {event.category}
                        </div>
                    )}
                    {event.categoryDescription && (
                        <div>
                            📄 <strong>Descripción:</strong> {event.categoryDescription}
                        </div>
                    )}
                </div>

                {/* Coordenadas - igual que velocidad */}
                <div style={{
                    padding: '8px 20px',
                    background: '#f1f5f9',
                    fontSize: '11px',
                    color: '#64748b',
                    textAlign: 'center'
                }}>
                    📍 {event.lat?.toFixed(6)}, {event.lng?.toFixed(6)}
                </div>
            </div>
        </div>
    );
};

export default StabilityEventDetailModal;
