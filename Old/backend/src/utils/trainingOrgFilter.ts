/**
 * Helper para asegurar filtrado por organización en consultas Training.
 * Uso: where: ensureOrgFilter({ ... }, orgId)
 */
export function ensureOrgFilter<T extends Record<string, unknown>>(
    where: T,
    orgId: string
): T & { organizationId: string } {
    return { ...where, organizationId: orgId };
}
