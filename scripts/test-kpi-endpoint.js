/**
 * Script para probar el endpoint /api/kpis/summary directamente
 */

const fetch = require('node-fetch');
const { logger } = require('./utils/logger');

async function testKPIEndpoint() {
    logger.info('🧪 PROBANDO ENDPOINT /api/kpis/summary');
    logger.info('=====================================\n');

    try {
        // URL del endpoint
        const baseUrl = 'http://localhost:9998';
        const endpoint = '/api/kpis/summary';
        
        // Parámetros de prueba (usando las fechas del dashboard)
        const params = new URLSearchParams({
            from: '2025-09-29',
            to: '2025-10-08',
            force: 'true'
        });

        const url = `${baseUrl}${endpoint}?${params.toString()}`;
        logger.info(`📡 URL: ${url}`);

        // Headers necesarios (simulando autenticación)
        const headers = {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer test-token', // Esto probablemente fallará, pero veremos el error
            'organizationId': 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26' // Bomberos Madrid
        };

        logger.info('📤 Enviando petición...');
        const response = await fetch(url, {
            method: 'GET',
            headers: headers
        });

        logger.info(`📥 Status: ${response.status} ${response.statusText}`);

        const responseText = await response.text();
        logger.info('📄 Respuesta:');
        logger.info(responseText);

        if (response.ok) {
            try {
                const data = JSON.parse(responseText);
                logger.info('\n✅ Respuesta parseada exitosamente');
                logger.info('📊 KPIs recibidos:');
                
                if (data.success && data.data) {
                    const kpis = data.data;
                    logger.info(`   - Horas de conducción: ${kpis.activity?.driving_hours_formatted || 'N/A'}`);
                    logger.info(`   - Kilómetros: ${kpis.activity?.km_total || 0} km`);
                    logger.info(`   - % Rotativo: ${kpis.activity?.rotativo_on_percentage || 0}%`);
                    logger.info(`   - Total sesiones: ${kpis.availability?.total_sessions || 0}`);
                    logger.info(`   - Total vehículos: ${kpis.availability?.total_vehicles || 0}`);
                    logger.info(`   - Eventos de estabilidad: ${kpis.stability?.total_incidents || 0}`);
                } else {
                    logger.warn('Respuesta no tiene la estructura esperada');
                }
            } catch (parseError) {
                logger.error('Error parseando JSON:', parseError.message);
            }
        } else {
            logger.error('Error en la petición');
        }

    } catch (error) {
        logger.error('Error durante la prueba:', error.message);
        
        if (error.code === 'ECONNREFUSED') {
            logger.info('💡 El backend no está ejecutándose en el puerto 9998');
            logger.info('   Ejecuta: iniciar.ps1 para iniciar el sistema');
        }
    }
}

// Ejecutar prueba
testKPIEndpoint().catch((err) => logger.error(err));
