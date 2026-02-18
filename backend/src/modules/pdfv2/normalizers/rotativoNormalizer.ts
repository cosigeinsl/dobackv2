import { PdfV2RotativoEvidence } from '../types/pdfV2ReportDto';

interface RotativoMeasurementLike {
    state?: string | null;
}

interface OperationalKeyLike {
    rotativoState?: boolean | null;
    keyTypeName?: string | null;
    startTime?: Date;
    endTime?: Date | null;
    duration?: number | null;
}

function sumDurationSeconds(keys: OperationalKeyLike[]): number {
    return keys.reduce((acc, key) => {
        if (typeof key.duration === 'number' && Number.isFinite(key.duration) && key.duration > 0) {
            return acc + key.duration;
        }

        if (key.startTime && key.endTime) {
            const sec = Math.max(0, Math.floor((key.endTime.getTime() - key.startTime.getTime()) / 1000));
            return acc + sec;
        }

        return acc;
    }, 0);
}

export function normalizeRotativoEvidence(params: {
    measurements: RotativoMeasurementLike[];
    operationalKeys: OperationalKeyLike[];
    totalSeconds: number;
}): PdfV2RotativoEvidence {
    const { measurements, operationalKeys, totalSeconds } = params;

    const onMeasurements = measurements.filter((m) => String(m.state || '').toUpperCase() === 'ON').length;
    if (onMeasurements > 0 && measurements.length > 1 && totalSeconds > 0) {
        const ratio = onMeasurements / measurements.length;
        return {
            source: 'rotativo_measurement',
            secondsOn: Math.round(totalSeconds * ratio),
            totalSeconds,
            note: 'Calculado desde RotativoMeasurement (proporción de muestras ON).'
        };
    }

    const candidateKeys = operationalKeys.filter((k) => {
        if (k.rotativoState === true) return true;
        const keyName = String(k.keyTypeName || '').toUpperCase();
        return keyName.includes('ROTATIVO');
    });

    if (candidateKeys.length > 0) {
        return {
            source: 'operational_key',
            secondsOn: sumDurationSeconds(candidateKeys),
            totalSeconds,
            note: 'Calculado desde OperationalKey con rotativoState/keyTypeName.'
        };
    }

    return {
        source: 'none',
        secondsOn: 0,
        totalSeconds,
        note: 'Sin evidencia de rotativo en RotativoMeasurement ni OperationalKey.'
    };
}
