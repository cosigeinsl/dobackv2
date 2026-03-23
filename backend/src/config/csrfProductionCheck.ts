/**
 * Producción + ENABLE_CSRF: no arrancar sin material criptográfico real para CSRF.
 */
export function shouldAbortStartupForWeakCsrfInProduction(
    nodeEnv: string,
    enableCsrf: boolean,
    csrfSecret: string | undefined,
    jwtSecret: string | undefined
): boolean {
    if (nodeEnv !== 'production' || !enableCsrf) {
        return false;
    }
    const material = (csrfSecret?.trim() || jwtSecret?.trim() || '') as string;
    return !material || material === 'csrf-secret-fallback';
}
