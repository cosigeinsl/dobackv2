// @ts-nocheck
import type { ApiResponse } from '../types/api';
import { logger } from '../utils/logger';
import { apiService } from './api';
import {
    ActivityMetrics,
    CompleteSummary,
    QualityMetrics,
    StabilityMetrics,
    StateInterval,
    StatesSummary
} from './kpiService';

/** Valores permitidos en query string (buildApiQuery) */
export type UnifiedDataQueryValue = string | number | boolean | string[] | undefined;

/**
 * Servicio unificado para cargar datos del dashboard
 * Centraliza la lógica de llamadas API y normalización de datos
 */

export interface UnifiedDataOptions {
    organizationId?: string;
    startDate?: string;
    endDate?: string;
    vehicleIds?: string[];
    /** Solo enviar force=true en refresco manual (Actualizar); carga normal usa caché */
    force?: boolean;
    [key: string]: any;
}

export interface KPIData {
    states: StatesSummary;
    activity: ActivityMetrics;
    stability: StabilityMetrics;
    quality?: QualityMetrics;
}

/**
 * Construye parámetros de query estandarizados para APIs
 */
export function buildApiQuery(options: UnifiedDataOptions): Record<string, UnifiedDataQueryValue> {
    const query: Record<string, UnifiedDataQueryValue> = {};

    if (options.organizationId) {
        query.organizationId = options.organizationId;
    }

    if (options.startDate) {
        query.startDate = options.startDate;
        query.from = options.startDate; // Compatibilidad con endpoints antiguos
    }

    if (options.endDate) {
        query.endDate = options.endDate;
        query.to = options.endDate; // Compatibilidad con endpoints antiguos
    }

    if (options.vehicleIds && options.vehicleIds.length > 0) {
        query['vehicleIds[]'] = options.vehicleIds;
        query.vehicleIds = options.vehicleIds; // Compatibilidad
    }

    // Agregar cualquier parámetro adicional (excluyendo force, que se trata en loadKPIData)
    Object.keys(options).forEach(key => {
        if (!['organizationId', 'startDate', 'endDate', 'vehicleIds', 'force'].includes(key)) {
            query[key] = options[key];
        }
    });

    return query;
}

/**
 * Normaliza nombres de severidad para consistencia
 */
export function normalizeSeverity(severity: string): 'grave' | 'moderada' | 'leve' {
    const normalized = severity.toLowerCase().trim();
    if (normalized.includes('grave') || normalized.includes('critical') || normalized.includes('crítico')) {
        return 'grave';
    }
    if (normalized.includes('moderada') || normalized.includes('moderate') || normalized.includes('moderado')) {
        return 'moderada';
    }
    if (normalized.includes('leve') || normalized.includes('light') || normalized.includes('minor')) {
        return 'leve';
    }
    // Default a leve si no se reconoce
    return 'leve';
}

/**
 * Carga datos de KPIs desde el endpoint unificado
 */
export async function loadKPIData(options: UnifiedDataOptions): Promise<KPIData> {
    try {
        const query = buildApiQuery(options);
        const params = new URLSearchParams();

        Object.keys(query).forEach(key => {
            const value = query[key];
            if (Array.isArray(value)) {
                value.forEach(v => params.append(key, String(v)));
            } else if (value !== undefined && value !== null) {
                params.append(key, String(value));
            }
        });

        // Solo enviar force=true en refresco manual (Actualizar); carga normal usa caché del backend
        if (options.force === true) {
            params.append('force', 'true');
        }

        const queryString = params.toString();
        const endpoint = `/api/kpis/summary${queryString ? `?${queryString}` : ''}`;

        logger.info('Cargando KPIs desde endpoint unificado', { endpoint, options, useCache: !options.force });

        const response = await apiService.get<CompleteSummary>(endpoint);

        // Extraer datos de la respuesta (envoltorio ApiResponse o cuerpo plano)
        let data: CompleteSummary;
        if (
            typeof response === 'object' &&
            response !== null &&
            'success' in response &&
            typeof (response as ApiResponse<CompleteSummary>).success === 'boolean'
        ) {
            const resp = response as ApiResponse<CompleteSummary>;
            if (resp.success && resp.data !== undefined && resp.data !== null) {
                data = resp.data;
            } else {
                throw new Error(resp.message || 'Invalid response format');
            }
        } else {
            data = response as CompleteSummary;
        }

        // ✅ LOG: Verificar qué datos se están recibiendo del backend
        logger.info('🔍 Frontend - Datos recibidos del backend:', {
            states: data.states?.states?.map((s: StateInterval) => ({
                key: s.key,
                name: s.name,
                duration_seconds: s.duration_seconds,
                duration_formatted: s.duration_formatted
            })),
            total_time_seconds: data.states?.total_time_seconds,
            total_time_formatted: data.states?.total_time_formatted
        });

        // Transformar a formato unificado
        return {
            states: data.states || {
                states: [],
                total_time_seconds: 0,
                total_time_formatted: '00:00:00',
                time_outside_station: 0,
                time_outside_formatted: '00:00:00'
            },
            activity: data.activity || {
                km_total: 0,
                driving_hours: 0,
                driving_hours_formatted: '00:00:00',
                rotativo_on_seconds: 0,
                rotativo_on_percentage: 0,
                rotativo_on_formatted: '00:00:00',
                emergency_departures: 0
            },
            stability: data.stability || {
                total_incidents: 0,
                critical: 0,
                moderate: 0,
                light: 0
            },
            quality: data.quality
        };
    } catch (error) {
        logger.error('Error cargando KPIs desde servicio unificado', { error, options });
        throw error;
    }
}

/**
 * Transforma KPIData a CompleteSummary para compatibilidad
 */
export function transformKPIDataToCompleteSummary(kpiData: KPIData): CompleteSummary {
    return {
        states: kpiData.states,
        activity: kpiData.activity,
        stability: kpiData.stability,
        quality: kpiData.quality
    };
}

