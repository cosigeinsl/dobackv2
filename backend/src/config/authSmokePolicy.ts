/**
 * Endpoints públicos /api/auth/test y /api/auth/test-simple: solo en no-producción
 * o si ENABLE_AUTH_SMOKE_ENDPOINTS=true (evita fingerprinting en prod).
 */
export function authSmokeEndpointsAllowed(nodeEnv: string, allowInProduction: boolean): boolean {
    return nodeEnv !== 'production' || allowInProduction;
}
