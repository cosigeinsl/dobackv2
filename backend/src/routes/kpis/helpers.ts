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
 */
export function parseDates(from?: string, to?: string): ParsedDates {
    let dateFrom: Date | undefined;
    let dateToExclusive: Date | undefined;

    if (from && to) {
        dateFrom = new Date(from);
        const toDate = new Date(to);
        dateToExclusive = new Date(toDate.getTime());
        dateToExclusive.setDate(dateToExclusive.getDate() + 1);
    }

    return { dateFrom, dateToExclusive };
}

/**
 * Obtiene organizationId del request (después de requireOrg)
 */
export function getOrgId(req: Request): string | null {
    return (req as any).orgId || (req as any).user?.organizationId || null;
}

