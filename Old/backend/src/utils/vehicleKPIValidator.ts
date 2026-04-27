/**
 * ✅ VALIDADOR DE CONSULTAS VehicleKPI
 * 
 * Previene errores comunes al consultar VehicleKPI con campos que no existen.
 * 
 * @version 1.0 - 2026-01-13
 */

import { Prisma } from '@prisma/client';
import { createLogger } from './logger';

const logger = createLogger('VehicleKPIValidator');

/**
 * Campos válidos en el modelo VehicleKPI
 */
export const VALID_VEHICLE_KPI_FIELDS = [
    'id',
    'vehicleId',
    'date',
    'clave2Minutes',
    'clave5Minutes',
    'outOfParkMinutes',
    'eventsHigh',
    'eventsModerate',
    'timeInWorkshop',
    'createdAt',
    'updatedAt',
    'Vehicle' // Relación
] as const;

/**
 * Campos que NO existen en VehicleKPI (errores comunes)
 */
export const INVALID_VEHICLE_KPI_FIELDS = [
    'drivingSeconds',  // ❌ NO EXISTE - usar clave2Minutes + clave5Minutes
    'distanceKm',      // ❌ NO EXISTE - usar AdvancedVehicleKPI.distanciaRecorrida
    'averageSpeed',    // ❌ NO EXISTE - calcular desde distancia y tiempo
    'drivingHours',    // ❌ NO EXISTE - calcular desde clave2Minutes + clave5Minutes
    'rotativoOn',      // ❌ NO EXISTE - usar AdvancedVehicleKPI
    'tiempoEnMovimiento' // ❌ NO EXISTE - usar AdvancedVehicleKPI
] as const;

/**
 * Valida que los campos en un select de VehicleKPI sean válidos
 */
export function validateVehicleKPISelect(select: Prisma.VehicleKPISelect | undefined): {
    valid: boolean;
    errors: string[];
    suggestions: string[];
} {
    if (!select) {
        return { valid: true, errors: [], suggestions: [] };
    }

    const errors: string[] = [];
    const suggestions: string[] = [];
    const selectFields = Object.keys(select);

    for (const field of selectFields) {
        if (INVALID_VEHICLE_KPI_FIELDS.includes(field as typeof INVALID_VEHICLE_KPI_FIELDS[number])) {
            errors.push(`Campo '${field}' no existe en VehicleKPI`);
            
            // Sugerencias
            if (field === 'drivingSeconds') {
                suggestions.push('Usar: clave2Minutes + clave5Minutes (en minutos, convertir a segundos)');
                suggestions.push('O usar: AdvancedVehicleKPI.tiempoEnMovimiento');
            } else if (field === 'distanceKm') {
                suggestions.push('Usar: AdvancedVehicleKPI.distanciaRecorrida');
            } else if (field === 'averageSpeed') {
                suggestions.push('Calcular desde: distancia / tiempo');
                suggestions.push('O usar: AdvancedVehicleKPI que tiene más campos');
            }
        } else if (!VALID_VEHICLE_KPI_FIELDS.includes(field as typeof VALID_VEHICLE_KPI_FIELDS[number])) {
            errors.push(`Campo '${field}' no reconocido en VehicleKPI`);
        }
    }

    return {
        valid: errors.length === 0,
        errors,
        suggestions
    };
}

/**
 * Helper para crear un select válido de VehicleKPI
 */
export function createValidVehicleKPISelect(fields?: string[]): Prisma.VehicleKPISelect {
    const defaultFields = ['id', 'vehicleId', 'date', 'clave2Minutes', 'clave5Minutes', 'outOfParkMinutes', 'eventsHigh', 'eventsModerate', 'timeInWorkshop'];
    
    const requestedFields = fields || defaultFields;
    const select: Prisma.VehicleKPISelect = {};

    for (const field of requestedFields) {
        if (VALID_VEHICLE_KPI_FIELDS.includes(field as typeof VALID_VEHICLE_KPI_FIELDS[number])) {
            (select as Record<string, boolean>)[field] = true;
        } else {
            logger.warn(`⚠️ Campo '${field}' ignorado - no existe en VehicleKPI`);
        }
    }
    
    return select;
}

/**
 * Ejemplo de uso correcto
 */
export const EXAMPLE_VALID_QUERY = {
    where: {
        vehicleId: 'some-vehicle-id',
        date: { gte: new Date('2025-01-01') }
    },
    select: createValidVehicleKPISelect([
        'id',
        'vehicleId',
        'date',
        'clave2Minutes',
        'clave5Minutes',
        'outOfParkMinutes',
        'eventsHigh',
        'eventsModerate'
    ])
};

/**
 * Ejemplo de uso INCORRECTO (causa el error)
 */
export const EXAMPLE_INVALID_QUERY = {
    where: {
        date: new Date('2025-10-21')
    },
    select: {
        id: true,
        drivingSeconds: true,  // ❌ NO EXISTE
        distanceKm: true,     // ❌ NO EXISTE
        averageSpeed: true,   // ❌ NO EXISTE
        vehicleId: true
    }
};
