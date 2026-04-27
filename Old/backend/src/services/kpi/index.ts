/**
 * KPI Services — Módulo centralizado
 * 
 * Este módulo consolida todos los servicios de KPI en una única入口.
 * 
 * Estructura:
 * - KPIEngine: Motor principal de cálculo
 * - KPICacheService: Cache optimizado
 * 
 * @module services/kpi
 */

// Motor principal
export { KPIEngine, kpiEngine } from './KPIEngine';
export type { KPIResult } from './KPIEngine';

// Cache
export { KPICacheService, kpiCacheService } from './KPICacheService';

// Legacy (deprecated, mantener por compatibilidad)
// export { KPICalculator } from '../kpiCalculator';
// export { calcularKPIsCompletos } from '../kpiCalculator';
