/**
 * Borra los 3 vehículos duplicados de la org Demo creados al re-subir archivos
 * (el sistema no encontraba los originales por identifier y creó nuevos).
 * Uso: desde backend: npx ts-node --transpile-only src/scripts/borrar-vehiculos-duplicados-demo.ts
 */

import { prisma } from '../lib/prisma';
import { deleteAllVehicleData } from '../services/VehicleDataDeletionService';
import { logger } from '../utils/logger';

const DEMO_ORG_ID = '459125d9-fd57-4cf6-a9b6-d172379673d7';

/** IDs de vehículos duplicados en org Demo (identifier {orgId}-DOBACK###; los originales son demo24, demo27, demo28). */
const DUPLICATE_VEHICLE_IDS = [
    '29733164-b359-421a-b7ca-0872ab81395e', // Vehículo 7 - DOBACK027 (original: demo27)
    '42d8f277-08b3-469e-8f4c-296e8db2bc54', // Vehículo 8 - DOBACK028 (original: demo28)
    'f20b6e1c-535f-4bcd-b3ca-ab390a4e6aea', // Vehículo 6 - DOBACK024 (original: demo24)
];

async function main() {
    logger.info('Iniciando borrado de vehículos duplicados en org Demo', {
        orgId: DEMO_ORG_ID,
        vehicleIds: DUPLICATE_VEHICLE_IDS,
    });

    for (const vehicleId of DUPLICATE_VEHICLE_IDS) {
        const result = await deleteAllVehicleData(vehicleId, DEMO_ORG_ID);
        if (result.success) {
            logger.info(result.message, {
                vehicleName: result.vehicleName,
                vehicleIdentifier: result.vehicleIdentifier,
            });
        } else {
            logger.warn('No se pudo borrar vehículo', { vehicleId, message: result.message });
        }
    }

    logger.info('Proceso de borrado de duplicados finalizado.');
}

main()
    .catch((e) => {
        logger.error('Error al borrar vehículos duplicados demo', e);
        process.exit(1);
    })
    .finally(() => {
        prisma.$disconnect();
        process.exit(0);
    });
