/**
 * Test de nuevos KPIs con lógica inteligente
 */

const http = require('http');
const { logger } = require('../utils/logger');

function consultarKPIs(filtros = '') {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'localhost',
            port: 9998,
            path: '/api/kpis/summary' + filtros,
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'x-organization-id': 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26'
            }
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => { data += chunk; });
            res.on('end', () => {
                try {
                    resolve(JSON.parse(data));
                } catch (error) {
                    resolve({ error: 'Invalid JSON', raw: data });
                }
            });
        });

        req.on('error', reject);
        req.setTimeout(5000, () => reject(new Error('Timeout')));
        req.end();
    });
}

async function main() {
    logger.info('\n═══════════════════════════════════════════════════════════');
    logger.info('TEST DE KPIs CON LÓGICA INTELIGENTE');
    logger.info('═══════════════════════════════════════════════════════════\n');

    // Esperar a que el backend se inicie
    logger.info('⏳ Esperando backend...');
    await new Promise(resolve => setTimeout(resolve, 3000));

    try {
        const resultado = await consultarKPIs();

        if (resultado.error) {
            logger.info('❌ Error:', resultado.error);
            if (resultado.raw) logger.info('Raw:', resultado.raw);
            return;
        }

        const data = resultado.data;

        logger.info('✅ Backend respondió correctamente\n');
        logger.info('═══════════════════════════════════════════════════════════');
        logger.info('RESULTADOS');
        logger.info('═══════════════════════════════════════════════════════════\n');

        // Estados
        logger.info('🔑 ESTADOS:\n');
        data.states.states.forEach(s => {
            logger.info(`   Clave ${s.key} (${s.name}): ${s.duration_formatted}`);
        });
        logger.info(`\n   TOTAL: ${data.states.total_time_formatted}`);
        logger.info(`   Fuera de Parque (2+3+4+5): ${data.states.time_outside_formatted}\n`);

        // Actividad
        logger.info('🚗 ACTIVIDAD:\n');
        logger.info(`   Kilómetros: ${data.activity.km_total} km`);
        logger.info(`   Horas Conducción: ${data.activity.driving_hours_formatted}`);
        logger.info(`   % Rotativo: ${data.activity.rotativo_on_percentage}%`);
        logger.info(`   Salidas en Emergencia: ${data.activity.emergency_departures}\n`);

        // Calcular velocidad promedio
        const avgSpeed = data.activity.driving_hours > 0
            ? (data.activity.km_total / data.activity.driving_hours).toFixed(2)
            : 0;
        logger.info(`   Velocidad Promedio Calculada: ${avgSpeed} km/h\n`);

        // Incidencias
        logger.info('⚠️  INCIDENCIAS:\n');
        logger.info(`   Total: ${data.stability.total_incidents}`);
        logger.info(`   Graves: ${data.stability.critical}`);
        logger.info(`   Moderadas: ${data.stability.moderate}`);
        logger.info(`   Leves: ${data.stability.light}\n`);

        // Validaciones
        logger.info('═══════════════════════════════════════════════════════════');
        logger.info('VALIDACIONES');
        logger.info('═══════════════════════════════════════════════════════════\n');

        const timeOutside = data.states.time_outside_station;
        const issues = [];

        if (timeOutside < 60) {
            issues.push('❌ Tiempo fuera de parque < 60 segundos');
        } else if (timeOutside < 3600) {
            issues.push('⚠️  Tiempo fuera de parque < 1 hora');
        } else {
            logger.info(`✅ Tiempo fuera de parque: ${Math.round(timeOutside/3600)} horas (realista)`);
        }

        if (parseFloat(avgSpeed) > 200) {
            issues.push(`❌ Velocidad imposible: ${avgSpeed} km/h`);
        } else if (parseFloat(avgSpeed) > 100) {
            issues.push(`⚠️  Velocidad alta: ${avgSpeed} km/h`);
        } else {
            logger.info(`✅ Velocidad promedio: ${avgSpeed} km/h (realista)`);
        }

        if (data.activity.km_total > 0 && timeOutside < 600) {
            issues.push(`❌ ${data.activity.km_total} km en ${timeOutside} segundos = imposible`);
        } else {
            logger.info(`✅ Kilómetros vs tiempo: coherente`);
        }

        if (data.stability.total_incidents > 0) {
            const todasLeves = data.stability.critical === 0 && data.stability.moderate === 0;
            if (todasLeves) {
                issues.push(`⚠️  Todas las incidencias son leves`);
            } else {
                logger.info(`✅ Incidencias distribuidas correctamente`);
            }
        }

        if (issues.length > 0) {
            logger.info('\n🚨 PROBLEMAS DETECTADOS:\n');
            issues.forEach(issue => logger.info(`   ${issue}`));
        } else {
            logger.info('\n🎉 TODOS LOS KPIs SON VÁLIDOS');
        }

        logger.info('\n═══════════════════════════════════════════════════════════\n');

    } catch (error) {
        logger.error('\n❌ Error consultando backend:', error.message);
        logger.info('   Verifica que el backend esté corriendo en puerto 9998\n');
    }
}

main();

