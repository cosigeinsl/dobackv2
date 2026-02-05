/**
 * Helpers para rutas de KPIs
 */

import { Request } from 'express';

export interface ParsedFilters {
    from?: string;
    to?: string;
    vehicleIds?: string[];
    force?: boolean;
}

export interface ParsedDates {
    dateFrom?: Date;
    dateToExclusive?: Date;
}

/**
 * Parsea y valida filtros de la request
 */
export function parseFilters(req: Request): ParsedFilters {
    const from = (req.query.from as string) || (req.query.startDate as string);
    const to = (req.query.to as string) || (req.query.endDate as string);
    const force = (req.query.force as string) === 'true';

    const vehicleIdsRaw = req.query['vehicleIds[]'] || req.query.vehicleIds;
    let vehicleIds: string[] | undefined;

    if (vehicleIdsRaw) {
        if (Array.isArray(vehicleIdsRaw)) {
            vehicleIds = vehicleIdsRaw as string[];
        } else {
            const vehicleIdsStr = vehicleIdsRaw as string;
            vehicleIds = vehicleIdsStr.includes(',')
                ? vehicleIdsStr.split(',').map(id => id.trim())
                : [vehicleIdsStr];
        }
    }

    return { from, to, vehicleIds, force };
}

/**
 * Convierte fechas string a Date
 * ✅ CORRECCIÓN: Asegurar que las fechas se interpreten correctamente en UTC
 * ✅ CORRECCIÓN: Validar y corregir fechas invertidas (from > to)
 */
export function parseDates(from?: string, to?: string): ParsedDates {
    let dateFrom: Date | undefined;
    let dateToExclusive: Date | undefined;

    if (from && to) {
        // ✅ CORRECCIÓN: Validar y corregir fechas invertidas
        // Si from > to, intercambiar (el frontend puede enviar fechas invertidas por error)
        let fromDate: Date;
        let toDate: Date;
        
        if (from.includes('T')) {
            fromDate = new Date(from);
        } else {
            // YYYY-MM-DD -> interpretar como UTC
            const [year, month, day] = from.split('-').map(Number);
            fromDate = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
        }
        
        if (to.includes('T')) {
            toDate = new Date(to);
        } else {
            // YYYY-MM-DD -> interpretar como UTC
            const [year, month, day] = to.split('-').map(Number);
            toDate = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
        }
        
        // ✅ CORRECCIÓN: Si from > to, intercambiar (fechas invertidas)
        if (fromDate.getTime() > toDate.getTime()) {
            // Intercambiar fechas
            const temp = fromDate;
            fromDate = toDate;
            toDate = temp;
        }
        
        dateFrom = fromDate;
        dateToExclusive = new Date(toDate.getTime());
        dateToExclusive.setUTCDate(dateToExclusive.getUTCDate() + 1);
    }

    return { dateFrom, dateToExclusive };
}

/**
 * Obtiene organizationId del request (después de requireOrg)
 */
export function getOrgId(req: Request): string | null {
    return (req as any).orgId || (req as any).user?.organizationId || null;
}

