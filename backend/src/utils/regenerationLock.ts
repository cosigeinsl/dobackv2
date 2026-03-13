/**
 * Exclusión mutua para regeneración e ingesta.
 * Evita que regeneración e ingesta escriban simultáneamente en tablas derivadas
 * (segmentos, eventos, violaciones, KPIs) para la misma organización.
 */

const regenerationLocks = new Set<string>();

/**
 * Intenta adquirir el lock para una organización.
 * @returns true si se adquirió, false si ya estaba en curso
 */
export function acquireRegenerationLock(orgId: string): boolean {
    if (regenerationLocks.has(orgId)) {
        return false;
    }
    regenerationLocks.add(orgId);
    return true;
}

/**
 * Libera el lock de una organización.
 */
export function releaseRegenerationLock(orgId: string): void {
    regenerationLocks.delete(orgId);
}

/**
 * Indica si hay regeneración en curso para una organización.
 * La ingesta debe omitir jobs de orgs con regeneración activa.
 */
export function isRegenerationInProgress(orgId: string): boolean {
    return regenerationLocks.has(orgId);
}
