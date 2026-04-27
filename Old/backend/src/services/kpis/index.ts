/**
 * 📊 SERVICIOS DE KPIs - INDEX
 * 
 * Exporta todos los servicios de KPIs para uso externo.
 * 
 * @version 1.0 - Refactor Auditoría 2026-01-05
 */

// Repositorio
export { kpisRepository } from './repositories/KPIsRepository';
export type {
    KPIFilters,
    DateRange,
    SessionBasic,
    OperationalSegment,
    GpsPoint,
    StabilityEventRaw
} from './repositories/KPIsRepository';

// Types/constants from KPIsCalculatorService (used by timeline and summary)
export type {
    OperationalKey,
    DurationMap,
    DayBoundary,
    TimelineAggregationResult
} from '../KPIsCalculatorService';
export {
    KPI_TIME_ZONE,
    KPI_DEFAULT_KEY,
    KPI_CONTINUITY_TTL_SECONDS,
    KPI_KEY_TTLS,
    KPI_KEYS,
    KPI_STATE_NAMES,
    formatDuration,
    createEmptyDurationMap,
    buildDayBoundaries,
    clipDurationToRange,
    getLocalDateString
} from '../KPIsCalculatorService';

// Timeline Service
export { kpiTimelineService } from './KPITimelineService';
export type { StatesResult, TimelineParams } from './KPITimelineService';

// Activity Service
export { kpiActivityService } from './KPIActivityService';
export type { ActivityResult } from './KPIActivityService';

// Stability Service
export { kpiStabilityService } from './KPIStabilityService';
export type { StabilityResult, EventDetail } from './KPIStabilityService';

// Quality Service
export { kpiQualityService } from './KPIQualityService';
export type { QualityResult } from './KPIQualityService';

// Summary Service (Facade)
export { kpisSummaryService } from './KPIsSummaryService';
export type { SummaryParams, SummaryResult as KPISummary } from './KPIsSummaryService';

