// Tipos para el sistema de filtros globales
export interface GlobalFilters {
    vehicles: string[];
    dateRange: {
        start: string;
        end: string;
    };
    rotativo: 'all' | 'on' | 'off';
    clave: ('0' | '2' | '5' | 'other')[];
    severity: ('G' | 'M' | 'L')[];
    roadType: string[];
    sessionType?: 'stability' | 'telemetry' | 'all';
}

export interface FilterPreset {
    id: string;
    name: string;
    filters: Partial<GlobalFilters>;
    selectedFireStation?: string; // ✅ Añadido: Parque seleccionado en el preset
    isDefault?: boolean;
}

export interface FilterState {
    filters: GlobalFilters;
    presets: FilterPreset[];
    activePreset: string | null;
    isLoading: boolean;
}

/** Vehículo en selectores de filtros (`/api/dashboard/vehicles`, `/api/vehicles`). */
export interface FilterVehicleOption {
    id: string;
    name?: string;
    identifier?: string;
    /** Identificador Doback legacy en algunas respuestas API. */
    dobackId?: string;
    licensePlate?: string;
    parkId?: string | null;
}

/** Parque en filtros (`/api/parks`). */
export interface FilterFireStationOption {
    id: string;
    name?: string;
    code?: string;
}

/** Parámetros de query derivados de filtros para peticiones API. */
export interface FiltersApiQuery {
    vehicles?: string;
    startDate?: string;
    endDate?: string;
    rotativo?: string;
    organizationId?: string;
    /** Compat: loaders que fusionan params o URLs legacy pueden leer from/to. */
    from?: string;
    to?: string;
    vehicleIds?: string | string[];
    /** Compat: repeat param en algunas rutas. */
    'vehicleIds[]'?: string | string[];
}

// Helper function to get date strings (se llama una sola vez al importar)
const getToday = () => new Date().toISOString().split('T')[0] || '';
const getYesterday = () => new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().split('T')[0] || '';
const getWeekAgo = () => new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0] || '';
const getMonthAgo = () => new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0] || '';
const getYearAgo = () => {
    const now = new Date();
    const yearAgo = new Date(now.getFullYear(), 0, 1); // 1 de enero del año actual
    return yearAgo.toISOString().split('T')[0] || '';
};

// Presets por defecto (calculados una vez al cargar el módulo)
// ✅ NOTA: Los presets por defecto NO tienen isDefault: true, por lo que se pueden eliminar
// Solo los presets marcados explícitamente con isDefault: true están protegidos
export const DEFAULT_FILTER_PRESETS: FilterPreset[] = [
    {
        id: 'yesterday',
        name: 'Ayer',
        filters: {
            dateRange: {
                // cambio aquí: el preset debe tomar los datos del día anterior cargado
                start: getYesterday(),
                end: getYesterday()
            },
            rotativo: 'all',
            clave: ['0', '2', '5', 'other'],
            severity: ['G', 'M', 'L'],
            roadType: []
        }
        // ✅ isDefault eliminado: ahora se puede eliminar si se desea
    },
    {
        id: 'week',
        name: 'Esta Semana',
        filters: {
            dateRange: {
                start: getWeekAgo(),
                end: getToday()
            },
            rotativo: 'all',
            clave: ['0', '2', '5', 'other'],
            severity: ['G', 'M', 'L'],
            roadType: []
        },
        isDefault: true // ✅ Protegido: no se puede eliminar
    },
    {
        id: 'month',
        name: 'Este Mes',
        filters: {
            dateRange: {
                start: getMonthAgo(),
                end: getToday()
            },
            rotativo: 'all',
            clave: ['0', '2', '5', 'other'],
            severity: ['G', 'M', 'L'],
            roadType: []
        },
        isDefault: true // ✅ Protegido: no se puede eliminar
    },
    {
        id: 'year',
        name: 'Este Año',
        filters: {
            dateRange: {
                start: getYearAgo(),
                end: getToday()
            },
            rotativo: 'all',
            clave: ['0', '2', '5', 'other'],
            severity: ['G', 'M', 'L'],
            roadType: []
        },
        isDefault: true // ✅ Protegido: no se puede eliminar
    },
    // cambio aquí: presets específicos para los datos reales cargados
    {
        id: 'doback-real-2025-09-29_2025-10-08',
        name: 'Datos Doback (29/09–08/10)',
        filters: {
            dateRange: {
                start: '2025-09-29',
                end: '2025-10-08'
            },
            rotativo: 'all',
            clave: ['0', '2', '5', 'other'],
            severity: ['G', 'M', 'L'],
            roadType: []
        }
    },
    {
        id: 'otros-datos-historico',
        name: 'Otros datos (Histórico)',
        filters: {
            // Rango amplio para revisar datos fuera del periodo Doback
            dateRange: {
                start: '2020-01-01',
                end: getToday()
            },
            rotativo: 'all',
            clave: ['0', '2', '5', 'other'],
            severity: ['G', 'M', 'L'],
            roadType: []
        }
    },
    {
        id: 'critical-only',
        name: 'Solo Críticos',
        filters: {
            severity: ['G'],
            rotativo: 'all',
            clave: ['0', '2', '5', 'other'],
            roadType: []
        }
    }
];

// ✅ Helper para limitar rangos de fechas a un máximo de días (optimización de rendimiento)
export const limitDateRange = (dateRange: { start?: string; end?: string }, maxDays = 7): { start: string; end: string } => {
    if (!dateRange.start || !dateRange.end) {
        const today = new Date().toISOString().split('T')[0] || '';
        const daysAgo = new Date(Date.now() - maxDays * 24 * 60 * 60 * 1000).toISOString().split('T')[0] || '';
        return { start: daysAgo, end: today };
    }

    const startDate = new Date(dateRange.start);
    const endDate = new Date(dateRange.end);
    const diffTime = Math.abs(endDate.getTime() - startDate.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    // Si el rango es mayor al máximo, limitarlo a los últimos maxDays días desde la fecha final
    if (diffDays > maxDays) {
        const limitedStart = new Date(endDate);
        limitedStart.setDate(limitedStart.getDate() - maxDays);
        return {
            start: limitedStart.toISOString().split('T')[0] || dateRange.start,
            end: dateRange.end
        };
    }

    return { start: dateRange.start, end: dateRange.end };
};

// Helper para obtener día anterior (ayer)
const _getYesterdayString = (): string => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    return yesterday.toISOString().split('T')[0] || '';
};

// Helper para obtener fecha de hace N días
const _getDaysAgoString = (daysAgo: number): string => {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    return date.toISOString().split('T')[0] || '';
};

// Helper para obtener fecha de hoy
const getTodayString = (): string => {
    return new Date().toISOString().split('T')[0] || '';
};

// Helper para primer día del mes actual
const _getFirstDayOfMonthString = (): string => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().split('T')[0] || '';
};

// Helper para primer día del año actual
const _getFirstDayOfYearString = (): string => {
    const d = new Date();
    d.setMonth(0);
    d.setDate(1);
    return d.toISOString().split('T')[0] || '';
};

// Helper para primer día de la semana actual (lunes)
// getDay(): 0=domingo, 1=lunes, ..., 6=sábado → (getDay() + 6) % 7 = días desde el lunes
const getFirstDayOfWeekString = (): string => {
    const d = new Date();
    const daysFromMonday = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - daysFromMonday);
    return d.toISOString().split('T')[0] || '';
};

// Filtros por defecto (calculados una vez al cargar el módulo)
// ✅ Usar principio de semana actual: cada semana muestra desde el lunes de esa semana
// Default: último mes completo (cubre datos recientes y backups de desarrollo)
const getOneMonthAgoString = (): string => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().split('T')[0] || '';
};

export const DEFAULT_FILTERS: GlobalFilters = {
    vehicles: [],
    dateRange: {
        start: getOneMonthAgoString(),
        end: getTodayString()
    },
    rotativo: 'all',
    clave: ['0', '2', '5', 'other'],
    severity: ['G', 'M', 'L'],
    roadType: [],
    sessionType: 'all'
};
