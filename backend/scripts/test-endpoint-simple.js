const { logger } = require('./utils/logger');
const fetch = require('node-fetch');
async function testEndpoint() {
    try {
        logger.info('🧪 Probando endpoint del dashboard...');
        
        // Esperar un momento para que el servidor se inicie
        await new Promise(resolve => setTimeout(resolve, 3000));
        
        const response = await fetch('http://localhost:3001/api/advanced-kpis/dashboard-format?vehicleId=f0c2abab-dd54-44ca-b249-820e7c524efa&date=2025-07-07');
        
        if (response.ok) {
            const data = await response.json();
            logger.info('✅ Endpoint del dashboard responde correctamente');
            logger.info('📊 Datos recibidos:', Object.keys(data).length, 'propiedades');
            
            if (data.kpiData) {
                logger.info('📈 Datos del KPI en el dashboard:');
                logger.info('  - Velocidad máxima:', data.kpiData.maxVelocidadAlcanzada, 'km/h');
                logger.info('  - Velocidad promedio:', data.kpiData.velocidadPromedio, 'km/h');
                logger.info('  - Distancia:', data.kpiData.distanciaRecorrida, 'km');
                logger.info('  - Tiempo fuera de parque:', data.kpiData.tiempoFueraParque, 'minutos');
                logger.info('  - Eventos críticos:', data.kpiData.eventosCriticos);
                logger.info('  - Total puntos GPS:', data.kpiData.totalPuntosGPS);
            }
        } else {
            logger.error('❌ Error en endpoint del dashboard:', response.status, response.statusText);
        }
        
    } catch (error) {
        logger.error('💥 Error probando endpoint:', error.message);
    }
}

testEndpoint();