/**
 * Tipos y utilidades para cálculo de estabilidad (compatibilidad con AdvancedEventDetector).
 * Implementación completa puede residir en otro módulo.
 */

export interface VehiclePhysicalConfig {
    massKg?: number;
    wheelbaseM?: number;
    trackWidthM?: number;
    heightOfCenterOfGravityM?: number;
}

export interface ImprovedStabilityMetrics {
    timestamp?: Date;
    lateralAcceleration?: number;
    rollAngle?: number;
    stabilityFactor?: number;
    ltrReal?: number;
    rolloverRisk?: number;
    siImproved?: number;
    drs?: number;
    loadTransfer?: number;
    totalAccG?: number;
    verticalAccG?: number;
    longitudinalAccG?: number;
    loadDistribution?: { asymmetry?: number; frontRearRatio?: number };
}
