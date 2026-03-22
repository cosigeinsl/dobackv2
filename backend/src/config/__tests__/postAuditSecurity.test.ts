import { authSmokeEndpointsAllowed } from '../authSmokePolicy';
import { shouldAbortStartupForWeakCsrfInProduction } from '../csrfProductionCheck';

describe('authSmokeEndpointsAllowed', () => {
    it('denies in production without flag', () => {
        expect(authSmokeEndpointsAllowed('production', false)).toBe(false);
    });
    it('allows in production with flag', () => {
        expect(authSmokeEndpointsAllowed('production', true)).toBe(true);
    });
    it('allows in development regardless of flag', () => {
        expect(authSmokeEndpointsAllowed('development', false)).toBe(true);
        expect(authSmokeEndpointsAllowed('test', false)).toBe(true);
    });
});

describe('shouldAbortStartupForWeakCsrfInProduction', () => {
    it('no abort when not production', () => {
        expect(shouldAbortStartupForWeakCsrfInProduction('development', true, '', '')).toBe(false);
    });
    it('no abort when CSRF off', () => {
        expect(shouldAbortStartupForWeakCsrfInProduction('production', false, '', 'x')).toBe(false);
    });
    it('abort when prod + CSRF + no secrets', () => {
        expect(shouldAbortStartupForWeakCsrfInProduction('production', true, '', '')).toBe(true);
    });
    it('abort on fallback literal', () => {
        expect(
            shouldAbortStartupForWeakCsrfInProduction('production', true, 'csrf-secret-fallback', '')
        ).toBe(true);
    });
    it('ok with JWT material', () => {
        expect(shouldAbortStartupForWeakCsrfInProduction('production', true, '', 'real-jwt-secret-min')).toBe(
            false
        );
    });
    it('ok with CSRF_SECRET', () => {
        expect(shouldAbortStartupForWeakCsrfInProduction('production', true, 'csrf-prod-secret', '')).toBe(
            false
        );
    });
});
