/**
 * Consultar BD PostgreSQL directamente usando SQL
 */

const { Client } = require('pg');
const { logger } = require('../utils/logger');

const client = new Client({
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres:cosigein@localhost:5432/dobacksoft'
});

async function main() {
    try {
        await client.connect();
        logger.info('\n✅ Conectado a PostgreSQL\n');
        logger.info('========================================');
        logger.info('ANÁLISIS COMPLETO DE BASE DE DATOS');
        logger.info('========================================\n');

        // 1. Conteos de tablas
        logger.info('📊 CONTEO DE REGISTROS:\n');
        
        const tables = [
            '"Session"',
            '"Vehicle"',
            '"RotativoMeasurement"',
            '"GpsMeasurement"',
            'stability_events',
            '"Geofence"',
            '"Organization"'
        ];

        for (const table of tables) {
            const result = await client.query(`SELECT COUNT(*) as count FROM ${table}`);
            logger.info(`${table.replace(/"/g, '').padEnd(25)} ${result.rows[0].count}`);
        }
        logger.info();

        // 2. Listar vehículos
        logger.info('🚒 VEHÍCULOS:\n');
        const vehicles = await client.query(`
            SELECT id, name, "licensePlate", "organizationId"
            FROM "Vehicle"
            LIMIT 10
        `);
        vehicles.rows.forEach(v => {
            logger.info(`   • ${v.name} (${v.licensePlate})`);
            logger.info(`     ID: ${v.id}`);
        });
        logger.info();

        // 3. Listar sesiones recientes con conteos
        logger.info('📋 ÚLTIMAS 5 SESIONES CON DATOS:\n');
        const sessions = await client.query(`
            SELECT 
                s.id,
                s."vehicleId",
                s."startTime",
                s."endTime",
                v.name as vehicle_name,
                (SELECT COUNT(*) FROM "RotativoMeasurement" WHERE "sessionId" = s.id) as rotativo_count,
                (SELECT COUNT(*) FROM "GpsMeasurement" WHERE "sessionId" = s.id) as gps_count,
                (SELECT COUNT(*) FROM stability_events WHERE session_id = s.id) as events_count
            FROM "Session" s
            JOIN "Vehicle" v ON s."vehicleId" = v.id
            ORDER BY s."startTime" DESC
            LIMIT 5
        `);

        if (sessions.rows.length === 0) {
            logger.info('   ⚠️  NO HAY SESIONES\n');
        } else {
            sessions.rows.forEach((s, idx) => {
                logger.info(`   ${idx + 1}. Sesión: ${s.id.substring(0, 8)}...`);
                logger.info(`      Vehículo: ${s.vehicle_name}`);
                logger.info(`      Inicio: ${s.startTime ? new Date(s.startTime).toISOString() : 'null'}`);
                logger.info(`      Fin: ${s.endTime ? new Date(s.endTime).toISOString() : 'null'}`);
                logger.info(`      Rotativo: ${s.rotativo_count} | GPS: ${s.gps_count} | Eventos: ${s.events_count}\n`);
            });
        }

        // 4. Analizar una sesión específica con datos
        logger.info('🔬 ANÁLISIS DETALLADO DE UNA SESIÓN CON DATOS:\n');
        const sessionWithData = await client.query(`
            SELECT 
                s.id,
                s."vehicleId",
                s."startTime",
                s."endTime",
                v.name as vehicle_name,
                v."licensePlate"
            FROM "Session" s
            JOIN "Vehicle" v ON s."vehicleId" = v.id
            WHERE EXISTS (SELECT 1 FROM "RotativoMeasurement" WHERE "sessionId" = s.id)
            AND EXISTS (SELECT 1 FROM "GpsMeasurement" WHERE "sessionId" = s.id)
            LIMIT 1
        `);

        if (sessionWithData.rows.length === 0) {
            logger.info('   ⚠️  NO HAY SESIONES CON DATOS COMPLETOS (Rotativo + GPS)\n');
        } else {
            const session = sessionWithData.rows[0];
            logger.info(`   Sesión ID: ${session.id}`);
            logger.info(`   Vehículo: ${session.vehicle_name} (${session.licensePlate})`);
            logger.info(`   Inicio: ${session.startTime ? new Date(session.startTime).toISOString() : 'null'}`);
            logger.info(`   Fin: ${session.endTime ? new Date(session.endTime).toISOString() : 'null'}\n`);

            // Analizar claves (rotativo)
            logger.info('   🔑 DISTRIBUCIÓN DE CLAVES (ROTATIVO):\n');
            const statesDistribution = await client.query(`
                SELECT 
                    state,
                    COUNT(*) as measurements,
                    MIN(timestamp) as first_measurement,
                    MAX(timestamp) as last_measurement
                FROM "RotativoMeasurement"
                WHERE "sessionId" = $1
                GROUP BY state
                ORDER BY state::int
            `, [session.id]);

            if (statesDistribution.rows.length === 0) {
                logger.info('      ⚠️  Sin mediciones de rotativo\n');
            } else {
                statesDistribution.rows.forEach(s => {
                    logger.info(`      Clave ${s.state}: ${s.measurements} mediciones`);
                    logger.info(`         Primera: ${new Date(s.first_measurement).toISOString()}`);
                    logger.info(`         Última: ${new Date(s.last_measurement).toISOString()}\n`);
                });
            }

            // Calcular duración por clave
            logger.info('   ⏱️  DURACIÓN POR CLAVE:\n');
            const durations = await client.query(`
                WITH ordered_measurements AS (
                    SELECT 
                        state,
                        timestamp,
                        LEAD(timestamp) OVER (ORDER BY timestamp) as next_timestamp
                    FROM "RotativoMeasurement"
                    WHERE "sessionId" = $1
                )
                SELECT 
                    state,
                    SUM(EXTRACT(EPOCH FROM (next_timestamp - timestamp))) as duration_seconds,
                    COUNT(*) as intervals
                FROM ordered_measurements
                WHERE next_timestamp IS NOT NULL
                GROUP BY state
                ORDER BY state::int
            `, [session.id]);

            let totalSeconds = 0;
            const statesDuration = {};
            
            durations.rows.forEach(d => {
                const seconds = parseFloat(d.duration_seconds) || 0;
                totalSeconds += seconds;
                statesDuration[d.state] = seconds;
                
                const hours = Math.floor(seconds / 3600);
                const mins = Math.floor((seconds % 3600) / 60);
                const secs = Math.floor(seconds % 60);
                const formatted = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
                
                logger.info(`      Clave ${d.state}: ${formatted} (${d.intervals} intervalos)`);
            });

            const hours = Math.floor(totalSeconds / 3600);
            const mins = Math.floor((totalSeconds % 3600) / 60);
            const secs = Math.floor(totalSeconds % 60);
            const totalFormatted = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
            logger.info(`\n      TOTAL: ${totalFormatted}\n`);

            // Calcular tiempo fuera de parque (2+3+4+5)
            const timeOutside = (statesDuration['2'] || 0) + (statesDuration['3'] || 0) + 
                               (statesDuration['4'] || 0) + (statesDuration['5'] || 0);
            const outHours = Math.floor(timeOutside / 3600);
            const outMins = Math.floor((timeOutside % 3600) / 60);
            const outSecs = Math.floor(timeOutside % 60);
            const outFormatted = `${String(outHours).padStart(2, '0')}:${String(outMins).padStart(2, '0')}:${String(outSecs).padStart(2, '0')}`;
            logger.info(`      Tiempo Fuera de Parque (2+3+4+5): ${outFormatted}\n`);

            // Analizar GPS
            logger.info('   🛰️  ANÁLISIS GPS:\n');
            const gpsStats = await client.query(`
                SELECT 
                    COUNT(*) as total_points,
                    COUNT(CASE WHEN latitude = 0 AND longitude = 0 THEN 1 END) as invalid_coords,
                    MIN(timestamp) as first_point,
                    MAX(timestamp) as last_point,
                    AVG(speed) as avg_speed,
                    MAX(speed) as max_speed
                FROM "GpsMeasurement"
                WHERE "sessionId" = $1
            `, [session.id]);

            const gps = gpsStats.rows[0];
            logger.info(`      Puntos GPS: ${gps.total_points}`);
            logger.info(`      Puntos inválidos (0,0): ${gps.invalid_coords}`);
            logger.info(`      Puntos válidos: ${parseInt(gps.total_points) - parseInt(gps.invalid_coords)}`);
            logger.info(`      Velocidad promedio: ${gps.avg_speed ? parseFloat(gps.avg_speed).toFixed(2) : 'N/A'} km/h`);
            logger.info(`      Velocidad máxima: ${gps.max_speed ? parseFloat(gps.max_speed).toFixed(2) : 'N/A'} km/h\n`);

            // Analizar eventos
            logger.info('   ⚠️  EVENTOS DE ESTABILIDAD:\n');
            const eventsStats = await client.query(`
                SELECT 
                    type,
                    COUNT(*) as count
                FROM stability_events
                WHERE session_id = $1
                GROUP BY type
                ORDER BY count DESC
            `, [session.id]);

            if (eventsStats.rows.length === 0) {
                logger.info('      ℹ️  No hay eventos de estabilidad\n');
            } else {
                eventsStats.rows.forEach(e => {
                    logger.info(`      ${e.type}: ${e.count}`);
                });
                logger.info();
            }
        }

        // 5. Análisis de geocercas
        logger.info('🗺️  GEOCERCAS:\n');
        const geofences = await client.query(`
            SELECT id, name, type FROM "Geofence"
            LIMIT 10
        `);

        if (geofences.rows.length === 0) {
            logger.info('   ⚠️  NO HAY GEOCERCAS CONFIGURADAS');
            logger.info('   → Sin geocercas, NO se puede determinar "Tiempo en Parque" basado en ubicación');
            logger.info('   → El "Tiempo en Parque" se calcula solo por Clave 1 del rotativo\n');
        } else {
            logger.info(`   ✅ Geocercas configuradas: ${geofences.rows.length}\n`);
            geofences.rows.forEach(g => {
                logger.info(`      • ${g.name} (${g.type})`);
            });
            logger.info();
        }

        logger.info('========================================');
        logger.info('ANÁLISIS COMPLETADO');
        logger.info('========================================\n');

    } catch (error) {
        logger.error('\n❌ ERROR:', error.message);
        logger.error(error);
    } finally {
        await client.end();
    }
}

main();

