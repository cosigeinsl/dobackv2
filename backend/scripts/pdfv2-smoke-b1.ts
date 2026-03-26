import express from 'express';
import request from 'supertest';
import { pdfV2Controller } from '../src/modules/pdfv2/controllers/pdfV2Controller';
import { extractPdfCorpus, countPages, hasNonEmptySignals, validateNoCorruptChars } from '../src/modules/pdfv2/validators/pdfv2Validators';
import { renderSessionReportHtml } from '../src/modules/pdfv2/render/templates/sessionReport';
import { renderComparatorReportHtml } from '../src/modules/pdfv2/render/templates/comparatorReport';
import { pdfV2Engine } from '../src/modules/pdfv2/engine/pdfV2Engine';
import { PdfV2ComparatorReportDTO, PdfV2SessionReportDTO } from '../src/modules/pdfv2/types/pdfV2ReportDto';

function assert(condition: unknown, message: string): void {
    if (!condition) throw new Error(message);
}

function applyMockAuth(req: any): void {
    req.user = { id: 'smoke-user', role: 'ADMIN', organizationId: 'smoke-org' };
    req.orgId = 'smoke-org';
}

function countOccurrences(haystack: string, needle: string): number {
    return haystack.split(needle).length - 1;
}

function validatePdf(pdfBuffer: Buffer, expectedTokens: string[], expectedMapSections = 1): void {
    assert(pdfBuffer.subarray(0, 4).toString() === '%PDF', 'Archivo inválido (%PDF)');
    assert(countPages(pdfBuffer) >= 1, 'PDF sin páginas');

    const corpus = extractPdfCorpus(pdfBuffer);
    assert(hasNonEmptySignals(corpus), 'Heurística página vacía: sin señales de contenido');
    assert(validateNoCorruptChars(corpus), 'Detectados caracteres corruptos (replacement/mojibake)');

    const normalizedCorpus = corpus.toUpperCase().replace(/[^A-Z0-9_]/g, '');
    expectedTokens.forEach((token) => {
        const normalizedToken = token.toUpperCase().replace(/[^A-Z0-9_]/g, '');
        assert(normalizedCorpus.includes(normalizedToken), `Token faltante: ${token}`);
    });

    assert(normalizedCorpus.includes('DISTANCE_SOURCE_'), 'distanceSource ausente en PDF');

    const mapSignals = countOccurrences(normalizedCorpus, 'MAP_AVAILABLE') + countOccurrences(normalizedCorpus, 'MAP_FALLBACK');
    assert(mapSignals >= expectedMapSections, `Mapa/placeholder insuficiente. Esperado >= ${expectedMapSections}, obtenido ${mapSignals}`);
}

function buildMockSession(sessionId: string, label: string): PdfV2SessionReportDTO {
    return {
        sessionId,
        vehicleId: `veh-${sessionId}`,
        vehicleLabel: label,
        startedAt: new Date().toISOString(),
        endedAt: new Date().toISOString(),
        metrics: {
            distanceKm: 12.3,
            distanceSource: 'gps_haversine',
            distanceNote: 'Mock distance',
            durationSeconds: 1800,
            avgSpeedKmh: 24.6,
            maxSpeedKmh: 72.1,
            rotativo: {
                source: 'operational_key',
                secondsOn: 300,
                totalSeconds: 1800,
                note: 'Mock evidence'
            },
            totalEvents: 3,
            totalStabilityEvents: 1,
            totalSpeedEvents: 1,
            totalGeofenceEvents: 1
        },
        events: [
            {
                id: `${sessionId}-st`,
                sessionId,
                category: 'stability',
                type: 'frenada_brusca',
                severity: 'moderada',
                timestamp: new Date().toISOString(),
                location: { lat: 40.4, lng: -3.7, address: 'Ubicacion no disponible' },
                metrics: { speedKmh: 34 }
            },
            {
                id: `${sessionId}-sp`,
                sessionId,
                category: 'speed',
                type: 'limite_superado',
                severity: 'grave',
                timestamp: new Date().toISOString(),
                location: { lat: 40.41, lng: -3.69, address: 'Ubicacion no disponible' },
                metrics: { speedKmh: 82, speedLimitKmh: 50, excessKmh: 32 }
            },
            {
                id: `${sessionId}-gf`,
                sessionId,
                category: 'geofence',
                type: 'ENTER',
                severity: 'info',
                timestamp: new Date().toISOString(),
                location: { lat: 40.42, lng: -3.68, address: 'Ubicacion no disponible' },
                metrics: { speedKmh: 15 }
            }
        ]
    };
}

async function runMockMode(): Promise<void> {
    const sessionA = buildMockSession('mock-a', 'Vehiculo A');
    const sessionB = buildMockSession('mock-b', 'Vehiculo B');
    const comparator: PdfV2ComparatorReportDTO = { sessionA, sessionB };

    const sessionHtml = renderSessionReportHtml({
        report: sessionA,
        route: [
            { lat: 40.4, lng: -3.7 },
            { lat: 40.41, lng: -3.69 },
            { lat: 40.42, lng: -3.68 }
        ]
    });

    const sessionPdf = await pdfV2Engine.generateReportPdf({
        html: sessionHtml,
        title: 'PDFV2 Session Mock',
        fallbackLines: ['PDFV2_SESSION_REPORT', 'SECTION_STABILITY', 'SECTION_SPEED', 'SECTION_GEOFENCE', 'DISTANCE_SOURCE_GPS_HAVERSINE', 'MAP_FALLBACK']
    });

    validatePdf(sessionPdf.buffer, [
        'PDFV2_SESSION_REPORT',
        'SECTION_STABILITY',
        'SECTION_SPEED',
        'SECTION_GEOFENCE'
    ], 1);

    const comparatorHtml = renderComparatorReportHtml({
        report: comparator,
        routeA: [
            { lat: 40.4, lng: -3.7 },
            { lat: 40.41, lng: -3.69 }
        ],
        routeB: [
            { lat: 40.42, lng: -3.68 },
            { lat: 40.43, lng: -3.67 }
        ]
    });

    const comparatorPdf = await pdfV2Engine.generateReportPdf({
        html: comparatorHtml,
        title: 'PDFV2 Comparator Mock',
        fallbackLines: ['PDFV2_COMPARATOR_REPORT', 'SECTION_MAP_A', 'SECTION_MAP_B', 'SECTION_STABILITY_A', 'SECTION_SPEED_A', 'SECTION_GEOFENCE_A', 'SECTION_STABILITY_B', 'SECTION_SPEED_B', 'SECTION_GEOFENCE_B', 'DISTANCE_SOURCE_A_GPS_HAVERSINE', 'DISTANCE_SOURCE_B_GPS_HAVERSINE', 'MAP_FALLBACK']
    });

    validatePdf(comparatorPdf.buffer, [
        'PDFV2_COMPARATOR_REPORT',
        'SECTION_MAP_A',
        'SECTION_MAP_B',
        'SECTION_STABILITY_A',
        'SECTION_SPEED_A',
        'SECTION_GEOFENCE_A',
        'SECTION_STABILITY_B',
        'SECTION_SPEED_B',
        'SECTION_GEOFENCE_B'
    ], 2);
}

async function runRealMode(sessionId: string): Promise<void> {
    const app = express();
    app.use(express.json());

    app.post('/session/:sessionId', (req, res, next) => {
        applyMockAuth(req);
        pdfV2Controller.generateSessionPdf(req as any, res as any).catch(next);
    });

    app.post('/comparator', (req, res, next) => {
        applyMockAuth(req);
        pdfV2Controller.generateComparatorPdf(req as any, res as any).catch(next);
    });

    const sessionResponse = await request(app).post(`/session/${sessionId}`).send({}).buffer();
    assert(sessionResponse.status === 200, `Session PDF HTTP ${sessionResponse.status}`);
    validatePdf(Buffer.from(sessionResponse.body), [
        'PDFV2_SESSION_REPORT',
        'SECTION_STABILITY',
        'SECTION_SPEED',
        'SECTION_GEOFENCE'
    ], 1);

    const comparatorResponse = await request(app)
        .post('/comparator')
        .send({ sessionAId: sessionId, sessionBId: sessionId })
        .buffer();
    assert(comparatorResponse.status === 200, `Comparator PDF HTTP ${comparatorResponse.status}`);
    validatePdf(Buffer.from(comparatorResponse.body), [
        'PDFV2_COMPARATOR_REPORT',
        'SECTION_MAP_A',
        'SECTION_MAP_B',
        'SECTION_STABILITY_A',
        'SECTION_SPEED_A',
        'SECTION_GEOFENCE_A',
        'SECTION_STABILITY_B',
        'SECTION_SPEED_B',
        'SECTION_GEOFENCE_B'
    ], 2);
}

async function main(): Promise<void> {
    const testSession = process.env.PDFV2_SMOKE_SESSION_ID;

    if (testSession) {
        await runRealMode(testSession);
    } else {
        await runMockMode();
    }

    process.stdout.write('PDFV2 smoke B1 OK\n');
}

main().catch((error: unknown) => {
    process.stderr.write(`PDFV2 smoke B1 FAIL: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
});
