#!/usr/bin/env ts-node
/**
 * Invalida la caché de límites de velocidad (LocalSpeedLimitService).
 * Ejecutar tras reimportar OSM o regenerar tiles de Valhalla.
 *
 * Uso: npm run speedlimit:invalidate-cache
 *
 * Nota: La caché es in-memory. Para el backend en ejecución, reiniciar
 * el proceso o actualizar OSM_GRAPH_VERSION en .env (la clave de cache
 * incluye graphVersion, por lo que cambiar la versión invalida efectivamente).
 */
import * as path from 'path';
import * as dotenv from 'dotenv';
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { localSpeedLimitService } from '../src/services/LocalSpeedLimitService';
import { createLogger } from '../src/utils/logger';

const logger = createLogger('InvalidateSpeedLimitCache');

async function main(): Promise<void> {
    localSpeedLimitService.limpiarCache();
    logger.info('Caché de límites de velocidad invalidada correctamente.');
}

main()
    .then(() => process.exit(0))
    .catch((err) => {
        logger.error('Error invalidando caché', { error: err });
        process.exit(1);
    });
