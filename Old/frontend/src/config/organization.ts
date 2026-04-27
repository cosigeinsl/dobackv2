/**
 * v15 T6-06: antes devolvía silenciosamente el UUID de Bomberos Madrid como fallback
 * cuando el usuario no tenía organizationId. Ese fallback hardcoded hacía que una
 * instancia futura para otra flota apuntara a datos de Bomberos Madrid sin que nadie
 * lo notara — un IDOR latente de front a back.
 *
 * Ahora el fallback desaparece. El backend (requireOrg) es la única fuente de verdad
 * del orgId efectivo de la request; el frontend no debe enviarlo como query param ni
 * inventarlo. Si el usuario no tiene org, los hooks deben esperar a que AuthContext
 * resuelva o mostrar empty state — no caer a un UUID del pasado.
 */
export function getOrganizationId(userOrganizationId?: string | null): string {
    return userOrganizationId ?? '';
}

