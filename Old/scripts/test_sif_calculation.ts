// Función de cálculo SIF (copiada de sifCalculator.ts)
function calculateSIF(params: { ay: number; az: number; k1?: number; k4?: number; h?: number }) {
    const { ay, az, k1 = 1.15, k4 = 1.1, h = 1.3 } = params;

    if (Math.abs(az) < 0.01) {
        return null;
    }

    const phi1F = Math.abs(Math.atan(ay / az));
    const phi1FDegrees = (phi1F * 180) / Math.PI;
    const phi1critF = Math.atan((k4 / 2) / h);
    const phi1critFDegrees = (phi1critF * 180) / Math.PI;
    const sif = 1 - k1 * (phi1F / phi1critF);
    const sifClamped = Math.max(0, Math.min(1, sif));

    return {
        sif: sifClamped,
        phi1F,
        phi1FDegrees,
        phi1critF,
        phi1critFDegrees
    };
}

const { logger } = require('./utils/logger');

// Ejemplo del output: ay: 7.40, az: 5.64
const test1 = calculateSIF({ ay: 7.40, az: 5.64, k1: 1.15, k4: 1.1, h: 1.3 });
logger.info('Test 1 (ay: 7.40, az: 5.64):', test1);

// Otro ejemplo: ay: 7.10, az: 6.50
const test2 = calculateSIF({ ay: 7.10, az: 6.50, k1: 1.15, k4: 1.1, h: 1.3 });
logger.info('Test 2 (ay: 7.10, az: 6.50):', test2);

// Caso extremo: ay muy grande, az normal
const test3 = calculateSIF({ ay: 10.0, az: 9.8, k1: 1.15, k4: 1.1, h: 1.3 });
logger.info('Test 3 (ay: 10.0, az: 9.8):', test3);

// Caso donde SIF debería ser negativo (antes del clamp)
const test4 = calculateSIF({ ay: 15.0, az: 5.0, k1: 1.15, k4: 1.1, h: 1.3 });
logger.info('Test 4 (ay: 15.0, az: 5.0):', test4);

// Caso donde az es muy pequeño (debería retornar null)
const test5 = calculateSIF({ ay: 7.40, az: 0.005, k1: 1.15, k4: 1.1, h: 1.3 });
logger.info('Test 5 (ay: 7.40, az: 0.005 - muy pequeño):', test5);
