/**
 * Diagnóstico forense: speedLimit=20 en AUTOPISTA_AUTOVIA
 * Coordenada: lat=40.478301, lon=-3.879957
 *
 * Ejecuta: npm run diagnostico:forense
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();
const TARGET_LAT = 40.478301;
const TARGET_LON = -3.879957;
const RADIUS = 0.005; // ~500m para capturar el punto

async function main() {
    logger.info('═══════════════════════════════════════════════════════════════');
    logger.info('  DIAGNÓSTICO FORENSE: speedLimit=20 en AUTOPISTA_AUTOVIA');
    logger.info(`  Coordenada: lat=${TARGET_LAT}, lon=${TARGET_LON}`);
    logger.info('═══════════════════════════════════════════════════════════════\n');

    // 1) Registro exacto en DB
    const violations = await prisma.$queryRaw<
        Array<{
            id: string;
            sessionId: string;
            timestamp: Date;
            lat: number;
            lon: number;
            speed: number;
            speedLimit: number;
            source: string | null;
            limitSource: string | null;
            confidence: string | null;
            confidenceScore: number | null;
            reviewStatus: string | null;
            roadType: string;
            vehicleId: string;
            organizationId: string;
            startTime: Date | null;
            endTime: Date | null;
            osmWayId: bigint | null;
            valhallaSnippet: unknown;
        }>
    >`
        SELECT id, "sessionId", timestamp, lat, lon, speed, "speedLimit",
               source, "limitSource", confidence, "confidenceScore", "reviewStatus",
               "roadType", "vehicleId", "organizationId",
               "startTime", "endTime", "osmWayId", "valhallaSnippet"
        FROM speed_violations
        WHERE lat BETWEEN ${TARGET_LAT - RADIUS} AND ${TARGET_LAT + RADIUS}
          AND lon BETWEEN ${TARGET_LON - RADIUS} AND ${TARGET_LON + RADIUS}
        ORDER BY timestamp DESC
        LIMIT 50
    `;

    const target = violations.find((v) => v.speedLimit === 20) ?? violations[0];
    if (!target) {
        logger.info('❌ No se encontraron registros en la zona.');
        return;
    }

    logger.info('1️⃣ REGISTRO EN DB');
    logger.info('───────────────────────────────────────────────────────────────');
    logger.info(`  id: ${target.id}`);
    logger.info(`  sessionId: ${target.sessionId}`);
    logger.info(`  timestamp: ${target.timestamp}`);
    logger.info(`  startTime: ${target.startTime}`);
    logger.info(`  lat/lon: ${target.lat}, ${target.lon}`);
    logger.info(`  speed: ${target.speed} km/h | speedLimit: ${target.speedLimit}`);
    logger.info(`  roadType: ${target.roadType} | source: ${target.source ?? target.limitSource}`);
    logger.info(`  reviewStatus: ${target.reviewStatus}`);
    logger.info(`  osmWayId (guardado): ${target.osmWayId ?? 'null'}`);
    if (target.valhallaSnippet && typeof target.valhallaSnippet === 'object') {
        const vs = target.valhallaSnippet as Record<string, unknown>;
        logger.info(`  valhallaSnippet: wayId=${vs.wayId} speed_limit=${vs.speed_limit} road_class=${vs.road_class} matchDistance=${vs.matchDistance}`);
    }
    if (violations.length > 1) {
        logger.info(`  (${violations.length} registros en zona; mostrando el de speedLimit=20 o el primero)`);
    }
    logger.info('');

    // 2) Puntos GPS de la sesión alrededor del timestamp
    const startWindow = target.startTime ?? target.timestamp;
    const from = new Date(startWindow.getTime() - 60 * 1000); // 60 s antes
    const to = new Date(startWindow.getTime() + 60 * 1000); // 60 s después

    const gpsPoints = await prisma.gpsMeasurement.findMany({
        where: {
            sessionId: target.sessionId,
            timestamp: { gte: from, lte: to }
        },
        orderBy: { timestamp: 'asc' },
        select: { latitude: true, longitude: true, timestamp: true }
    });

    logger.info('2️⃣ PUNTOS GPS DE LA SESIÓN (ventana ±60s)');
    logger.info('───────────────────────────────────────────────────────────────');
    logger.info(`  Puntos encontrados: ${gpsPoints.length}`);
    if (gpsPoints.length > 0) {
        logger.info(`  Rango: ${gpsPoints[0].timestamp} → ${gpsPoints[gpsPoints.length - 1].timestamp}`);
        logger.info('  Primeros 5:', gpsPoints.slice(0, 5).map((p) => `(${p.latitude.toFixed(6)}, ${p.longitude.toFixed(6)})`).join(' | '));
    }
    logger.info('');

    // 3) Llamada a Valhalla trace_attributes
    const shape =
        gpsPoints.length >= 2
            ? gpsPoints.map((p, i) => ({
                  lat: p.latitude,
                  lon: p.longitude,
                  time: i
              }))
            : [
                  { lat: TARGET_LAT - 0.00005, lon: TARGET_LON - 0.00005, time: 0 },
                  { lat: TARGET_LAT, lon: TARGET_LON, time: 1 },
                  { lat: TARGET_LAT + 0.00005, lon: TARGET_LON + 0.00005, time: 2 }
              ];

    const valhallaUrl = process.env.VALHALLA_URL ?? 'http://localhost:8002';
    const body = {
        shape: shape.map((s) => ({ lat: s.lat, lon: s.lon })),
        costing: 'auto',
        shape_match: 'map_snap',
        gps_accuracy: 5,
        search_radius: 25,
        filters: {
            attributes: [
                'edge.id',
                'edge.way_id',
                'edge.speed_limit',
                'edge.road_class',
                'edge.use',
                'edge.name',
                'edge.length',
                'matched.distance_from_trace_point',
                'matched.type'
            ],
            action: 'include'
        }
    };

    logger.info('3️⃣ VALHALLA trace_attributes');
    logger.info('───────────────────────────────────────────────────────────────');
    logger.info(`  URL: ${valhallaUrl}/trace_attributes`);
    logger.info(`  Puntos en shape: ${shape.length}`);

    try {
        const res = await fetch(`${valhallaUrl}/trace_attributes`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });

        if (!res.ok) {
            logger.info(`  ❌ Valhalla error ${res.status}: ${await res.text()}`);
            logger.info('  (¿Valhalla corriendo? docker compose --profile valhalla up -d)');
            return;
        }

        const data = (await res.json()) as {
            edges?: Array<{
                way_id?: number;
                speed_limit?: number;
                road_class?: string;
                use?: string;
                name?: string;
                length?: number;
                id?: string;
            }>;
            matched_points?: Array<{
                edge_index?: number;
                distance_from_trace_point?: number;
                type?: string;
            }>;
        };

        const edges = data.edges ?? [];
        const matched = data.matched_points ?? [];

        logger.info(`  Edges: ${edges.length} | Matched points: ${matched.length}`);
        logger.info('');
        logger.info('  EDGES (way_id, speed_limit, road_class, use, name):');
        edges.forEach((e, i) => {
            logger.info(`    [${i}] way_id=${e.way_id} speed_limit=${e.speed_limit} road_class=${e.road_class} use=${e.use ?? '-'} name=${e.name ?? '-'}`);
        });
        logger.info('');
        logger.info('  MATCHED POINTS (edge_index, distance_from_trace_point, type):');
        matched.forEach((m, i) => {
            logger.info(`    [${i}] edge_index=${m.edge_index} distance=${m.distance_from_trace_point}m type=${m.type ?? '-'}`);
        });

        // Punto central (índice medio)
        const midIdx = Math.floor(matched.length / 2);
        const midMatch = matched[midIdx];
        const midEdge = midMatch ? edges[midMatch.edge_index ?? 0] : null;
        if (midEdge) {
            logger.info('');
            logger.info('  PUNTO CENTRAL (índice ~medio):');
            logger.info(`    way_id: ${midEdge.way_id}`);
            logger.info(`    speed_limit: ${midEdge.speed_limit}`);
            logger.info(`    road_class: ${midEdge.road_class}`);
            logger.info(`    use: ${midEdge.use ?? 'null'}`);
            logger.info(`    name: ${midEdge.name ?? 'null'}`);
            logger.info(`    distance_from_trace: ${midMatch?.distance_from_trace_point ?? '?'} m`);
        }

        // 4) Consultar road_speed_limits por way_id si tenemos
        const wayId = midEdge?.way_id;
        if (wayId != null) {
            const osmRow = await prisma.$queryRaw<
                Array<{ osm_way_id: bigint; maxspeed: number; road_type: string | null; highway: string | null }>
            >`
                SELECT osm_way_id, maxspeed, road_type, highway
                FROM road_speed_limits
                WHERE osm_way_id = ${wayId}
                LIMIT 1
            `.catch(() => [] as Array<{ osm_way_id: bigint; maxspeed: number; road_type: string | null; highway: string | null }>);
            if (osmRow.length > 0) {
                logger.info('');
                logger.info('4️⃣ OSM road_speed_limits (way_id=' + wayId + ')');
                logger.info('───────────────────────────────────────────────────────────────');
                logger.info(`  maxspeed: ${osmRow[0].maxspeed} | road_type: ${osmRow[0].road_type} | highway: ${osmRow[0].highway}`);
            } else {
                logger.info('');
                logger.info('4️⃣ OSM road_speed_limits');
                logger.info('───────────────────────────────────────────────────────────────');
                logger.info(`  way_id ${wayId} no encontrado en road_speed_limits (tabla no existe o way fuera de Madrid)`);
            }
        }

        // Guardar JSON para evidencia
        const fs = await import('fs');
        const path = await import('path');
        const outDir = path.join(process.cwd(), 'audit');
        if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
        const outPath = path.join(outDir, `forense-autopista-20-${target.sessionId.slice(0, 8)}.json`);
        fs.writeFileSync(
            outPath,
            JSON.stringify(
                {
                    targetViolation: target,
                    gpsPointsCount: gpsPoints.length,
                    valhallaRequest: { shapeCount: shape.length, firstPoint: shape[0], lastPoint: shape[shape.length - 1] },
                    valhallaResponse: { edges, matched_points: matched }
                },
                null,
                2
            ),
            'utf-8'
        );
        logger.info('');
        logger.info(`  Evidencia guardada: ${outPath}`);
    } catch (err: unknown) {
        logger.info(`  ❌ Error: ${err instanceof Error ? err.message : String(err)}`);
        logger.info('  (¿Valhalla corriendo en localhost:8002?)');
    }

    logger.info('');
    logger.info('═══════════════════════════════════════════════════════════════');
}

main()
    .catch((e) => {
        logger.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
