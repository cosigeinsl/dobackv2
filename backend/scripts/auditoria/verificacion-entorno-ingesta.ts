/**
 * Lee configuración estática relevante para ingesta (allowedVehicles, DRIFT_CORRECTION).
 * Uso: npx ts-node --transpile-only scripts/auditoria/verificacion-entorno-ingesta.ts
 */
import * as dotenv from 'dotenv';
import * as path from 'path';
dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config({ path: path.join(__dirname, '../../../.env') });

import { UPLOAD_CONFIG } from '../../src/services/upload/UploadConfig';

async function main() {
    console.log('\n=== Entorno ingesta (código + env) ===\n');
    console.log('UPLOAD_CONFIG.allowedVehicles:', JSON.stringify(UPLOAD_CONFIG.allowedVehicles));
    console.log(
        '  → Lista vacía = todos los vehículos permitidos (DOBACK024 no excluido por defecto).'
    );
    const drift = process.env.DRIFT_CORRECTION_ENABLED;
    console.log('process.env.DRIFT_CORRECTION_ENABLED:', drift === undefined ? '(no definido → false)' : drift);
    console.log(
        '  → Solo si === "true" se aplica corrección de drift al roll en UnifiedFileProcessorV2.\n'
    );
}

main().catch(console.error);
