// @deprecated — Use features.ts for typed feature flags with environment detection.
// This file is kept only for backward compatibility with tests.
// The FLEETMIND flag should be moved to features.ts.
// All other flags are permanently ON and should be removed (dead feature flags).
export const FEATURE_FLAGS = {
    DASHBOARD_KPIS: true,
    ADVANCED_TELEMETRY: true,
    GEOFENCES: true,
    AI_ANALYSIS: true,
    ADVANCED_REPORTS: true,
    OBSERVABILITY: true,
    FLEET_MANAGEMENT: true,
    SMART_PROCESSING: true,
    KNOWLEDGE_BASE: true,
    STABILITY_COMPARISON: true,
    EXECUTIVE_KPIS: true,
    ADVANCED_ANALYTICS: true,
    FLEETMIND: import.meta.env.VITE_FLEETMIND_ENABLED === 'true'
} as const;
