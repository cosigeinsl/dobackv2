import { randomUUID } from 'crypto';

/**
 * Shim CJS-compatible para `uuid` en Jest.
 * uuid >=11 es ESM-only y rompe Jest con "SyntaxError: Unexpected token 'export'".
 * Mapea vía moduleNameMapper en jest.config.js. El código productivo sigue usando
 * el paquete real. Cierra finding T5-02 (Audit v14-FULL).
 */
export const v4 = () => randomUUID();
export const v1 = v4;
export default { v4, v1 };
