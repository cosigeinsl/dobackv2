import type { Request } from 'express';
import {
    PIPELINE_SYSTEM_ORG_ID,
    PIPELINE_SYSTEM_USER_ID,
    requireOrgForLegacyUpload,
    resolveOrgUserForCmadridBatch
} from '../pipelineOrgContext';

function mockReq(partial: Partial<Request> & { orgId?: string; user?: { id?: string } }): Request {
    return partial as Request;
}

describe('pipelineOrgContext', () => {
    describe('requireOrgForLegacyUpload', () => {
        it('rechaza sin orgId', () => {
            const r = requireOrgForLegacyUpload(mockReq({ orgId: undefined }));
            expect('status' in r && r.status).toBe(400);
            expect('code' in r && r.code).toBe('ORG_CONTEXT_REQUIRED');
        });

        it('acepta orgId', () => {
            const r = requireOrgForLegacyUpload(mockReq({ orgId: 'org-1' }));
            expect(r).toEqual({ organizationId: 'org-1' });
        });

        it('rechaza orgId vacío', () => {
            const r = requireOrgForLegacyUpload(mockReq({ orgId: '   ' }));
            expect('status' in r).toBe(true);
        });
    });

    describe('resolveOrgUserForCmadridBatch', () => {
        it('sin fallback: exige org y user', () => {
            expect(
                resolveOrgUserForCmadridBatch(mockReq({ orgId: 'o1', user: { id: 'u1' } }), false)
            ).toEqual({ organizationId: 'o1', userId: 'u1' });
            const noOrg = resolveOrgUserForCmadridBatch(mockReq({ user: { id: 'u1' } }), false);
            expect('status' in noOrg && noOrg.status).toBe(400);
            const noUser = resolveOrgUserForCmadridBatch(mockReq({ orgId: 'o1', user: {} }), false);
            expect('status' in noUser && noUser.status).toBe(401);
        });

        it('con fallback: rellena SYSTEM', () => {
            const r = resolveOrgUserForCmadridBatch(mockReq({}), true);
            expect(r).toEqual({
                organizationId: PIPELINE_SYSTEM_ORG_ID,
                userId: PIPELINE_SYSTEM_USER_ID
            });
        });

        it('ADMIN sin req.orgId: usa adminExplicitOrgId', () => {
            const r = resolveOrgUserForCmadridBatch(mockReq({ user: { id: 'admin-1' } }), false, 'org-demo');
            expect(r).toEqual({ organizationId: 'org-demo', userId: 'admin-1' });
        });
    });
});
