import * as fs from 'fs';
import * as path from 'path';

const { logger } = require('../utils/logger');

interface CombinedSample {
    timestamp: string;
    recommendedKey: string;
    movement: string;
    distanceFromPrevKm: number;
    cumulativeDistanceKm: number;
    speedKmh: number | null;
    geofence: string | null;
    sessionId: number | null;
}

interface VehicleReport {
    samples: CombinedSample[];
    segmentos?: Array<{
        clave: string;
        geocerca: string | null;
        distanciaKm: number;
        muestras: number;
        sessionId: number | null;
        inicio: string;
        fin: string;
    }>;
}

const BASE_DIR = path.join(
    process.cwd(),
    'temp',
    'analisis',
    'geocercas-rotativo-gps'
);

function loadVehicleReport(vehicleId: string): VehicleReport {
    const filePath = path.join(
        BASE_DIR,
        vehicleId,
        `reporte_geocercas_rotativo_gps_${vehicleId}.json`
    );
    if (!fs.existsSync(filePath)) {
        throw new Error(`No existe el reporte para ${vehicleId}: ${filePath}`);
    }
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as VehicleReport;
}

function formatNumber(value: number, decimals: number = 2): string {
    return value.toLocaleString('es-ES', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
    });
}

function analyzeClave3(vehicleId: string): void {
    const report = loadVehicleReport(vehicleId);
    const clave3Samples = (report.samples ?? []).filter(
        (sample) => sample.recommendedKey === 'clave3'
    );

    if (clave3Samples.length === 0) {
        logger.info(`No hay muestras clave3 en ${vehicleId}`);
        return;
    }

    const totalDistance = clave3Samples.reduce(
        (acc, sample) => acc + (sample.distanceFromPrevKm ?? 0),
        0
    );
    const totalSamples = clave3Samples.length;
    const nonStationaryCount = clave3Samples.filter(
        (sample) => sample.movement !== 'stationary'
    ).length;

    const averageSpeed = (() => {
        const speeds = clave3Samples
            .map((sample) => sample.speedKmh)
            .filter((speed): speed is number => typeof speed === 'number');
        if (speeds.length === 0) {
            return null;
        }
        const sum = speeds.reduce((acc, speed) => acc + speed, 0);
        return sum / speeds.length;
    })();

    logger.info('='.repeat(80));
    logger.info(`📊 Auditoría Clave 3 – Vehículo ${vehicleId}`);
    logger.info('='.repeat(80));
    logger.info(`Muestras clave3: ${totalSamples.toLocaleString('es-ES')}`);
    logger.info(`Distancia acumulada: ${formatNumber(totalDistance, 3)} km`);
    logger.info(
        `Muestras con movement !== "stationary": ${nonStationaryCount.toLocaleString('es-ES')} (${formatNumber(
            (nonStationaryCount / totalSamples) * 100
        )} %)`
    );
    if (averageSpeed !== null) {
        logger.info(`Velocidad media (solo valores válidos): ${formatNumber(averageSpeed, 2)} km/h`);
    } else {
        logger.info('Velocidad media: sin datos válido');
    }

    const bySession = new Map<number, { samples: number; distance: number }>();
    for (const sample of clave3Samples) {
        if (sample.sessionId === null) {
            continue;
        }
        if (!bySession.has(sample.sessionId)) {
            bySession.set(sample.sessionId, { samples: 0, distance: 0 });
        }
        const entry = bySession.get(sample.sessionId)!;
        entry.samples += 1;
        entry.distance += sample.distanceFromPrevKm ?? 0;
    }

    const topSessions = Array.from(bySession.entries())
        .sort((a, b) => b[1].distance - a[1].distance)
        .slice(0, 10);

    if (topSessions.length > 0) {
        logger.info('\nTop sesiones por distancia en clave3:');
        for (const [sessionId, { samples, distance }] of topSessions) {
            logger.info(
                `  Sesión ${sessionId}: ${formatNumber(distance, 3)} km · ${samples.toLocaleString('es-ES')} muestras`
            );
        }
    }

    const segments = (report.segmentos ?? []).filter(
        (segment) => segment.clave === 'clave3'
    );

    if (segments.length > 0) {
        const totalSegmentsDistance = segments.reduce(
            (acc, segment) => acc + (segment.distanciaKm ?? 0),
            0
        );
        logger.info('\nResumen segmentos clave3:');
        logger.info(
            `  Segmentos: ${segments.length.toLocaleString('es-ES')} · Distancia total: ${formatNumber(
                totalSegmentsDistance,
                3
            )} km`
        );
        logger.info('  Segmentos con más distancia:');
        for (const segment of segments.sort((a, b) => b.distanciaKm - a.distanciaKm).slice(0, 10)) {
            logger.info(
                `    Sesión ${segment.sessionId ?? '-'} · ${formatNumber(
                    segment.distanciaKm,
                    3
                )} km · ${segment.muestras.toLocaleString('es-ES')} muestras (${segment.inicio} → ${segment.fin})`
            );
        }
    }
}

const vehicleId = process.argv[2];
if (!vehicleId) {
    logger.error('Uso: npx ts-node scripts/analisis/auditar-clave3.ts <vehicleId>');
    process.exit(1);
}

try {
    analyzeClave3(vehicleId);
} catch (error) {
    logger.error('Error durante la auditoría:', (error as Error).message);
    process.exit(1);
}

