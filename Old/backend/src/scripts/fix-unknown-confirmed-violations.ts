/**
 * Degrada violaciones CONFIRMED con roadType='unknown' o speedLimit=0 a NOT_CONFIRMED.
 * Añade reasonCode MISSING_ROADTYPE o MISSING_LIMIT.
 * Ejecutar una vez tras detectar el bug.
 *
 * Uso: npm run fix:unknown-confirmed-violations
 */

import './regenerar-env';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

async function main() {
    const toFix = await prisma.speedViolation.findMany({
        where: {
            confirmationStatus: 'CONFIRMED',
            OR: [{ roadType: 'unknown' }, { speedLimit: 0 }]
        },
        select: { id: true, roadType: true, speedLimit: true, reasonCodes: true }
    });

    if (toFix.length === 0) {
        logger.info('No hay violaciones CONFIRMED con roadType=unknown o speedLimit=0.');
        return;
    }

    let countMissingRoadtype = 0;
    let countMissingLimit = 0;

    for (const v of toFix) {
        const codes = (v.reasonCodes as string[] | null) ?? [];
        const newCodes: string[] = [...codes];
        if (v.roadType === 'unknown' && !newCodes.includes('MISSING_ROADTYPE')) {
            newCodes.push('MISSING_ROADTYPE');
            countMissingRoadtype++;
        }
        if (v.speedLimit === 0 && !newCodes.includes('MISSING_LIMIT')) {
            newCodes.push('MISSING_LIMIT');
            countMissingLimit++;
        }

        await prisma.speedViolation.update({
            where: { id: v.id },
            data: {
                confirmationStatus: 'NOT_CONFIRMED',
                reasonCodes: newCodes
            }
        });
    }

    logger.info(`Degradadas ${toFix.length} violaciones CONFIRMED a NOT_CONFIRMED`, {
        missingRoadtype: countMissingRoadtype,
        missingLimit: countMissingLimit
    });
}

main()
    .then(() => process.exit(0))
    .catch((e) => {
        logger.error(e);
        process.exit(1);
    });
