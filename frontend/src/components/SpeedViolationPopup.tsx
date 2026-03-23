// @ts-nocheck
import React, { useMemo } from 'react';
import { SEVERITY_COLORS_SPEED } from '../constants/severityColors';
import { useGeocoding } from '../hooks/useGeocoding';
import type { SpeedViolation } from '../types/deviceControl';

interface SpeedViolationPopupProps {
    violation: SpeedViolation;
    getRoadTypeText: (roadType: string) => string;
    vehicleDisplayName?: string;
}

// Formatear duración en segundos a formato legible
const formatDuration = (seconds: number): string => {
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (minutes < 60) return secs > 0 ? `${minutes}m ${secs}s` : `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
};

const SpeedViolationPopup: React.FC<SpeedViolationPopupProps> = ({ violation, getRoadTypeText, vehicleDisplayName }) => {
    // Memoizar las coordenadas para evitar re-renderizados innecesarios
    const coords = useMemo(() => ({
        lat: violation.lat,
        lng: violation.lng
    }), [violation.lat, violation.lng]);

    const { address, loading: geocodingLoading } = useGeocoding(coords.lat, coords.lng, {
        fallbackToCoords: true
    });

    const getViolationColor = (type: string): string => {
        switch (type) {
            case 'grave':
                return SEVERITY_COLORS_SPEED.grave.main;
            case 'moderada':
                return SEVERITY_COLORS_SPEED.moderada.main;
            case 'leve':
                return SEVERITY_COLORS_SPEED.leve.main;
            default:
                return '#9CA3AF';
        }
    };

    // Memoizar la ubicación para evitar re-renderizados
    const displayLocation = useMemo(() => {
        return geocodingLoading ? 'Cargando dirección...' : (address || `${violation.lat.toFixed(4)}, ${violation.lng.toFixed(4)}`);
    }, [geocodingLoading, address, violation.lat, violation.lng]);

    // Memoizar el color de violación
    const violationColor = useMemo(() => getViolationColor(violation.violationType), [violation.violationType]);

    return (
        <div style={{
            fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
            maxWidth: '300px',
            background: 'white',
            borderRadius: '8px',
            overflow: 'hidden',
            boxShadow: '0 4px 16px rgba(0,0,0,0.15)'
        }}>
            {/* Header */}
            <div style={{
                background: `linear-gradient(135deg, ${violationColor}, ${violationColor}dd)`,
                color: 'white',
                padding: '10px 14px',
                textAlign: 'center',
                fontWeight: 'bold',
                fontSize: '15px',
                textShadow: '0 2px 4px rgba(0,0,0,0.3)'
            }}>
                🚗 Exceso de Velocidad
            </div>

            {/* Severidad */}
            <div style={{
                padding: '8px 14px',
                textAlign: 'center',
                fontWeight: 'bold',
                fontSize: '12px',
                color: violationColor,
                background: violation.violationType === 'grave' ? '#ffebee' :
                    violation.violationType === 'moderada' ? '#fff3e0' : '#fef3c7',
                borderBottom: '1px solid #eee'
            }}>
                Clasificación: {violation.violationType.toUpperCase()}
            </div>

            {/* Ubicación */}
            <div style={{
                padding: '8px 14px',
                textAlign: 'center',
                color: '#374151',
                fontSize: '12px',
                fontWeight: '500',
                borderBottom: '1px solid #eee',
                background: '#f8fafc',
                lineHeight: '1.4'
            }}>
                📍 {displayLocation}
            </div>

            {/* Hora / Duración del episodio */}
            <div style={{
                padding: '6px 14px',
                textAlign: 'center',
                color: '#666',
                fontSize: '11px',
                borderBottom: '1px solid #eee'
            }}>
                🕐 {new Date(violation.timestamp).toLocaleString('es-ES')}
                {violation.durationSeconds && (
                    <div style={{ marginTop: '2px', fontSize: '10px', color: '#888' }}>
                        Duración: {formatDuration(violation.durationSeconds)}
                        {violation.distanceKm && ` • ${violation.distanceKm.toFixed(2)} km`}
                    </div>
                )}
            </div>

            {/* Datos técnicos en grid */}
            <div style={{
                padding: '12px 14px',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '8px'
            }}>
                {/* Velocidad */}
                <div style={{
                    padding: '6px 10px',
                    borderRadius: '6px',
                    textAlign: 'center',
                    background: '#ffebee',
                    border: '2px solid #f44336'
                }}>
                    <div style={{ fontSize: '10px', color: '#666', marginBottom: '3px' }}>VELOCIDAD</div>
                    <div style={{ fontSize: '16px', fontWeight: 'bold', color: '#d32f2f' }}>
                        {violation.speed} km/h
                    </div>
                </div>

                {/* Límite */}
                <div style={{
                    padding: '6px 10px',
                    borderRadius: '6px',
                    textAlign: 'center',
                    background: '#f5f5f5',
                    border: '2px solid #e0e0e0'
                }}>
                    <div style={{ fontSize: '10px', color: '#666', marginBottom: '3px' }}>LÍMITE DGT</div>
                    <div style={{ fontSize: '14px', fontWeight: 'bold', color: '#666' }}>
                        {violation.speedLimit} km/h
                    </div>
                </div>

                {/* Exceso MÁXIMO */}
                <div style={{
                    padding: '6px 10px',
                    borderRadius: '6px',
                    textAlign: 'center',
                    background: '#fff3e0',
                    border: '2px solid #ff9800',
                    gridColumn: 'span 2'
                }}>
                    <div style={{ fontSize: '10px', color: '#666', marginBottom: '3px' }}>
                        EXCESO MÁXIMO {violation.totalViolations ? `(${violation.totalViolations} pts)` : ''}
                    </div>
                    <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#f57c00' }}>
                        +{(violation.excess || (violation.speed - violation.speedLimit)).toFixed(2)} km/h
                    </div>
                    {violation.avgExcess && violation.avgExcess !== violation.excess && (
                        <div style={{ fontSize: '9px', color: '#888', marginTop: '2px' }}>
                            Promedio: +{violation.avgExcess.toFixed(1)} km/h
                        </div>
                    )}
                </div>
            </div>

            {/* Info adicional */}
            <div style={{
                padding: '10px 14px',
                background: '#f8fafc',
                borderTop: '1px solid #eee',
                fontSize: '11px',
                color: '#475569',
                lineHeight: '1.5'
            }}>
                <div style={{ marginBottom: '4px' }}>
                    📍 <strong>Vehículo:</strong> {vehicleDisplayName ?? violation.vehicleName}
                </div>
                <div style={{ marginBottom: '4px' }}>
                    🚨 <strong>Rotativo:</strong> {violation.rotativoOn ? '🔴 Encendido' : '⚪ Apagado'}
                </div>
                <div style={{ marginBottom: '4px' }}>
                    🏞️ <strong>Ubicación:</strong> {violation.inPark ? 'Dentro del parque' : 'Fuera del parque'}
                </div>
                <div>
                    🛣️ <strong>Tipo de vía:</strong> {getRoadTypeText(violation.roadType)}
                </div>
            </div>

            {/* Coordenadas */}
            <div style={{
                padding: '6px 14px',
                background: '#f1f5f9',
                fontSize: '10px',
                color: '#64748b',
                textAlign: 'center'
            }}>
                📍 {violation.lat.toFixed(4)}, {violation.lng.toFixed(4)}
            </div>
        </div>
    );
};

export default SpeedViolationPopup;
