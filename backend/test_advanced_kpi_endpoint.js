const { logger } = require('./scripts/utils/logger');
const axios = require('axios');
async function testAdvancedKPIEndpoint() {
    try {
        logger.info('🧪 Probando endpoint de KPIs avanzados...');
        
        // Primero obtener un token de autenticación
        const loginResponse = await axios.post('http://localhost:9998/auth/login', {
            username: 'admin',
            password: 'admin123'
        }, {
            withCredentials: true
        });
        
        logger.info('✅ Login exitoso');
        
        // Obtener vehículos para tener un vehicleId válido
        const vehiclesResponse = await axios.get('http://localhost:9998/vehicles', {
            withCredentials: true
        });
        
        if (!vehiclesResponse.data.data || vehiclesResponse.data.data.length === 0) {
            logger.info('❌ No hay vehículos disponibles');
            return;
        }
        
        const vehicle = vehiclesResponse.data.data[0];
        logger.info(`🚗 Usando vehículo: ${vehicle.name} (${vehicle.id})`);
        
        // Probar endpoint de KPIs avanzados
        const kpiResponse = await axios.get(`http://localhost:9998/advanced-kpi/dashboard`, {
            params: {
                vehicleId: vehicle.id,
                organizationId: vehicle.organizationId,
                date: new Date().toISOString().slice(0, 10)
            },
            withCredentials: true
        });
        
        logger.info('✅ KPIs avanzados obtenidos exitosamente');
        logger.info('\n📊 DATOS DE KPIs AVANZADOS:');
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        
        const kpiData = kpiResponse.data.data;
        
        // Mostrar cajas principales
        logger.info('\n🏢 ESTADOS DEL VEHÍCULO:');
        kpiData.mainBoxes.forEach((box, index) => {
            logger.info(`  ${index + 1}. ${box.title}: ${box.value} ${box.unit}`);
            if (box.details) {
                Object.entries(box.details).forEach(([key, value]) => {
                    logger.info(`     - ${key}: ${value}`);
                });
            }
        });
        
        // Mostrar cajas de velocidad
        logger.info('\n🚗 VELOCIDAD Y EXCESOS:');
        kpiData.speedBoxes.forEach((box, index) => {
            logger.info(`  ${index + 1}. ${box.title}: ${box.value} ${box.unit}`);
            if (box.details) {
                Object.entries(box.details).forEach(([key, value]) => {
                    logger.info(`     - ${key}: ${value}`);
                });
            }
        });
        
        // Mostrar excesos de velocidad
        logger.info('\n⚠️ EXCESOS DE VELOCIDAD POR CATEGORÍA:');
        kpiData.speedExcessBoxes.forEach((box, index) => {
            logger.info(`  ${index + 1}. ${box.title}: ${box.value} ${box.unit} - ${box.description}`);
        });
        
        // Mostrar eventos
        logger.info('\n⚠️ EVENTOS DE ESTABILIDAD:');
        kpiData.eventBoxes.forEach((box, index) => {
            logger.info(`  ${index + 1}. ${box.title}: ${box.value} ${box.unit}`);
            if (box.details) {
                Object.entries(box.details).forEach(([key, value]) => {
                    logger.info(`     - ${key}: ${value}`);
                });
            }
        });
        
        // Mostrar estadísticas generales
        logger.info('\n📈 ESTADÍSTICAS GENERALES:');
        kpiData.statsBoxes.forEach((box, index) => {
            logger.info(`  ${index + 1}. ${box.title}: ${box.value} ${box.unit}`);
        });
        
        // Mostrar claves operativas
        logger.info('\n🔑 CLAVES OPERATIVAS:');
        kpiData.operationalKeys.forEach((box, index) => {
            logger.info(`  ${index + 1}. ${box.title}: ${box.value} ${box.unit} - ${box.description}`);
        });
        
        // Mostrar resumen de datos crudos
        logger.info('\n📋 RESUMEN DE DATOS CRUDOS:');
        const rawData = kpiData.rawData;
        logger.info(`  • Tiempo total: ${rawData.totalTiempo} minutos`);
        logger.info(`  • Distancia recorrida: ${Math.round(rawData.distanciaRecorrida / 1000)} km`);
        logger.info(`  • Velocidad máxima: ${rawData.maxVelocidadAlcanzada} km/h`);
        logger.info(`  • Eventos críticos: ${rawData.eventosCriticos}`);
        logger.info(`  • Eventos peligrosos: ${rawData.eventosPeligrosos}`);
        logger.info(`  • Eventos moderados: ${rawData.eventosModerados}`);
        logger.info(`  • Eventos leves: ${rawData.eventosLeves}`);
        
        logger.info('\n✅ Endpoint de KPIs avanzados funcionando correctamente');
        
    } catch (error) {
        logger.error('❌ Error:', error.response?.data || error.message);
        
        if (error.response?.status === 401) {
            logger.info('🔐 Error de autenticación - verificar credenciales');
        } else if (error.response?.status === 404) {
            logger.info('🔍 Endpoint no encontrado - verificar ruta');
        } else if (error.response?.status === 500) {
            logger.info('💥 Error interno del servidor - verificar logs');
        }
    }
}

testAdvancedKPIEndpoint(); 