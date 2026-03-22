/**
 * Contexto de organización para el pipeline subida → sesiones (P0 multi-tenant).
 * Sin org explícita no se procesa; fallback SYSTEM solo si flag + no producción.
 */

import type { Request } from 'express';

/** Seed: usuario/organización sistema (solo con PIPELINE_ALLOW_SYSTEM_ORG_FALLBACK en dev). */
export const PIPELINE_SYSTEM_USER_ID = '00000000-0000-0000-0000-000000000001';
export const PIPELINE_SYSTEM_ORG_ID = '00000000-0000-0000-0000-000000000002';

export type PipelineOrgError = {
    status: number;
    code: string;
    message: string;
};

/**
 * POST /api/upload (legacy): exige req.orgId (requireOrg ya corrió).
 */
export function requireOrgForLegacyUpload(req: Request): { organizationId: string } | PipelineOrgError {
    const organizationId = req.orgId;
    if (!organizationId?.trim()) {
        return {
            status: 400,
            code: 'ORG_CONTEXT_REQUIRED',
            message:
                'Se requiere organización para subir. Si es ADMIN, envíe organizationId (query, body JSON o header X-Organization-ID).'
        };
    }
    return { organizationId };
}

/**
 * POST /api/upload/process-all-cmadrid: org + usuario reales salvo fallback controlado.
 * @param adminExplicitOrgId - Si ADMIN no tiene req.orgId (requireOrg), org elegida (body/header); ignorar si ya hay req.orgId (MANAGER).
 */
export function resolveOrgUserForCmadridBatch(
    req: Request,
    allowSystemFallback: boolean,
    adminExplicitOrgId?: string | null
): { organizationId: string; userId: string } | PipelineOrgError {
    let organizationId =
        (req.orgId && String(req.orgId).trim()) ||
        (adminExplicitOrgId && String(adminExplicitOrgId).trim()) ||
        '';
    let userId = (req as { user?: { id?: string } }).user?.id?.trim() || '';

    if (allowSystemFallback) {
        if (!organizationId) {
            organizationId = PIPELINE_SYSTEM_ORG_ID;
        }
        if (!userId) {
            userId = PIPELINE_SYSTEM_USER_ID;
        }
    }

    if (!organizationId) {
        return {
            status: 400,
            code: 'ORG_CONTEXT_REQUIRED',
            message:
                'process-all-cmadrid requiere organización. ADMIN: envíe organizationId. En desarrollo puede usar PIPELINE_ALLOW_SYSTEM_ORG_FALLBACK=true.'
        };
    }
    if (!userId) {
        return {
            status: 401,
            code: 'USER_CONTEXT_REQUIRED',
            message: 'Usuario autenticado sin id; no se puede asociar el reporte de procesamiento.'
        };
    }

    return { organizationId, userId };
}
