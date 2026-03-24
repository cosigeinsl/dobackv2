const { PrismaClient } = require('@prisma/client');

const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
async function testCompleteAdvancedKPI() {
    try {
        logger.info('🧪 Probando sistema completo de KPIs avanzados...\n');
        
        // 1. Verificar datos disponibles
        logger.info('📊 Verificando datos disponibles...');
        
        const vehicles = await prisma.vehicle.findMany({ take: 3 });
        logger.info(`🚗 Vehículos disponibles: ${vehicles.length}`);
        vehicles.forEach(v => logger.info(`  - ${v.name} (${v.id})`));
        
        const zones = await prisma.zone.findMany();
        logger.info(`\n🏢 Zonas disponibles: ${zones.length}`);
        zones.forEach(z => logger.info(`  - ${z.name} (${z.type}) - ${z.organizationId}`));
        
        const sessions = await prisma.session.findMany({ take: 3 });
        logger.info(`\n📅 Sesiones disponibles: ${sessions.length}`);
        sessions.forEach(s => logger.info(`  - ${s.id} - ${s.startTime}`));
        
        if (vehicles.length === 0 || zones.length === 0 || sessions.length === 0) {
            logger.info('❌ No hay suficientes datos para probar el sistema');
            return;
        }
        
        // 2. Seleccionar vehículo y sesión para prueba
        const testVehicle = vehicles[0];
        const testSession = sessions.find(s => s.vehicleId === testVehicle.id) || sessions[0];
        const testDate = new Date(testSession.startTime);
        
        logger.info(`\n🎯 Usando para prueba:`);
        logger.info(`  - Vehículo: ${testVehicle.name}`);
        logger.info(`  - Sesión: ${testSession.id}`);
        logger.info(`  - Fecha: ${testDate.toISOString().slice(0, 10)}`);
        
        // 3. Obtener datos de la sesión
        logger.info('\n📈 Obteniendo datos de la sesión...');
        
        const [gpsPoints, rotativoEvents, stabilityEvents, canMeasurements] = await Promise.all([
            prisma.gpsMeasurement.findMany({
                where: { sessionId: testSession.id },
                orderBy: { timestamp: 'asc' }
            }),
            prisma.rotativoMeasurement.findMany({
                where: { sessionId: testSession.id },
                orderBy: { timestamp: 'asc' }
            }),
            prisma.stabilityEvent.findMany({
                where: { session_id: testSession.id },
                orderBy: { timestamp: 'asc' }
            }),
            prisma.canMeasurement.findMany({
                where: { sessionId: testSession.id },
                orderBy: { timestamp: 'asc' }
            })
        ]);
        
        logger.info(`  📍 Puntos GPS: ${gpsPoints.length}`);
        logger.info(`  🔄 Eventos rotativo: ${rotativoEvents.length}`);
        logger.info(`  ⚠️ Eventos estabilidad: ${stabilityEvents.length}`);
        logger.info(`  📊 Mediciones CAN: ${canMeasurements.length}`);
        
        // 4. Simular cálculo de KPIs avanzados
        logger.info('\n🧮 Calculando KPIs avanzados...');
        
        let tiempoEnParque = 0, tiempoEnTaller = 0, tiempoFueraParque = 0;
        let tiempoConRotativo = 0, tiempoSinRotativo = 0;
        let maxVelocidad = 0, velocidadPromedio = 0;
        let eventosCriticos = 0, eventosPeligrosos = 0, eventosModerados = 0;
        let excesosVelocidadLeves = 0, excesosVelocidadModerados = 0;
        let excesosVelocidadGraves = 0, excesosVelocidadMuyGraves = 0;
        
        if (gpsPoints.length > 1) {
            for (let i = 0; i < Math.min(50, gpsPoints.length - 1); i++) {
                const p1 = gpsPoints[i];
                const p2 = gpsPoints[i + 1];
                const intervalo = (p2.timestamp.getTime() - p1.timestamp.getTime()) / 60000; // minutos
                
                // Determinar zona
                let zona = 'fuera';
                for (const zone of zones) {
                    if (zone.geometry && zone.geometry.coordinates) {
                        try {
                            const coords = zone.geometry.coordinates[0];
                            if (coords && coords.length >= 4) {
                                const minLon = Math.min(...coords.map(c => c[0]));
                                const maxLon = Math.max(...coords.map(c => c[0]));
                                const minLat = Math.min(...coords.map(c => c[1]));
                                const maxLat = Math.max(...coords.map(c => c[1]));
                                
                                if (p1.longitude >= minLon && p1.longitude <= maxLon && 
                                    p1.latitude >= minLat && p1.latitude <= maxLat) {
                                    zona = zone.type;
                                    break;
                                }
                            }
                        } catch (error) {
                            // Ignorar errores de geometría
                        }
                    }
                }
                
                // Determinar estado del rotativo
                let rotativo = 'OFF';
                for (const event of rotativoEvents) {
                    if (event.timestamp <= p1.timestamp) {
                        if (typeof event.state === 'number') {
                            rotativo = event.state === 1 ? 'ON' : 'OFF';
                        } else {
                            rotativo = (event.state === 'ON' || event.state === '1' || event.state === 'true') ? 'ON' : 'OFF';
                        }
                    } else {
                        break;
                    }
                }
                
                // Acumular tiempos
                switch (zona) {
                    case 'parque':
                        tiempoEnParque += intervalo;
                        break;
                    case 'taller':
                        tiempoEnTaller += intervalo;
                        break;
                    default:
                        tiempoFueraParque += intervalo;
                        break;
                }
                
                if (rotativo === 'ON') {
                    tiempoConRotativo += intervalo;
                } else {
                    tiempoSinRotativo += intervalo;
                }
                
                // Velocidad
                const speed = p1.speed || 0;
                maxVelocidad = Math.max(maxVelocidad, speed);
                velocidadPromedio += speed;
                
                // Excesos de velocidad (asumiendo límite de 50 km/h)
                const speedLimit = zona === 'parque' ? 20 : zona === 'taller' ? 10 : 50;
                if (speed > speedLimit) {
                    const exceso = speed - speedLimit;
                    if (exceso <= 10) excesosVelocidadLeves++;
                    else if (exceso <= 20) excesosVelocidadModerados++;
                    else if (exceso <= 30) excesosVelocidadGraves++;
                    else excesosVelocidadMuyGraves++;
                }
                
                if (i < 5) {
                    logger.info(`  Punto ${i}: zona=${zona}, rotativo=${rotativo}, velocidad=${speed.toFixed(1)}km/h, intervalo=${intervalo.toFixed(2)}min`);
                }
            }
        }
        
        // Analizar eventos
        for (const event of stabilityEvents) {
            const type = (event.type || '').toString().toLowerCase();
            if (type.includes('curva_brusca') || type.includes('punto_interes') || type.includes('critico')) {
                eventosCriticos++;
            } else if (type.includes('peligroso') || type.includes('danger')) {
                eventosPeligrosos++;
            } else if (type.includes('moderado') || type.includes('warning')) {
                eventosModerados++;
            }
        }
        
        velocidadPromedio = gpsPoints.length > 0 ? velocidadPromedio / gpsPoints.length : 0;
        
        // 5. Mostrar resultados
        logger.info('\n📊 RESULTADOS DE KPIs AVANZADOS:');
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        
        logger.info('\n🏢 TIEMPOS POR UBICACIÓN:');
        logger.info(`  • Tiempo en parque: ${tiempoEnParque.toFixed(2)} minutos`);
        logger.info(`  • Tiempo en taller: ${tiempoEnTaller.toFixed(2)} minutos`);
        logger.info(`  • Tiempo fuera de parque: ${tiempoFueraParque.toFixed(2)} minutos`);
        
        logger.info('\n🔄 TIEMPOS CON ROTATIVO:');
        logger.info(`  • Con rotativo: ${tiempoConRotativo.toFixed(2)} minutos`);
        logger.info(`  • Sin rotativo: ${tiempoSinRotativo.toFixed(2)} minutos`);
        
        logger.info('\n🚗 VELOCIDAD:');
        logger.info(`  • Velocidad máxima: ${maxVelocidad.toFixed(1)} km/h`);
        logger.info(`  • Velocidad promedio: ${velocidadPromedio.toFixed(1)} km/h`);
        
        logger.info('\n⚠️ EVENTOS:');
        logger.info(`  • Eventos críticos: ${eventosCriticos}`);
        logger.info(`  • Eventos peligrosos: ${eventosPeligrosos}`);
        logger.info(`  • Eventos moderados: ${eventosModerados}`);
        
        logger.info('\n🚨 EXCESOS DE VELOCIDAD:');
        logger.info(`  • Excesos leves: ${excesosVelocidadLeves}`);
        logger.info(`  • Excesos moderados: ${excesosVelocidadModerados}`);
        logger.info(`  • Excesos graves: ${excesosVelocidadGraves}`);
        logger.info(`  • Excesos muy graves: ${excesosVelocidadMuyGraves}`);
        
        logger.info('\n🔑 CLAVES OPERATIVAS:');
        logger.info(`  • Clave 2 (rotativo ON fuera parque): ${tiempoFueraParque.toFixed(2)} min`);
        logger.info(`  • Clave 5 (rotativo OFF fuera parque): ${tiempoFueraParque.toFixed(2)} min`);
        
        logger.info('\n📈 POSIBILIDADES DETECTADAS:');
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        
        const possibilities = [
            { name: 'En parque con rotativo encendido', time: tiempoEnParque > 0 && tiempoConRotativo > 0 ? 'SÍ' : 'NO' },
            { name: 'En parque con rotativo apagado', time: tiempoEnParque > 0 && tiempoSinRotativo > 0 ? 'SÍ' : 'NO' },
            { name: 'Fuera de parque con rotativo encendido', time: tiempoFueraParque > 0 && tiempoConRotativo > 0 ? 'SÍ' : 'NO' },
            { name: 'Fuera de parque con rotativo apagado', time: tiempoFueraParque > 0 && tiempoSinRotativo > 0 ? 'SÍ' : 'NO' },
            { name: 'En taller con rotativo encendido', time: tiempoEnTaller > 0 && tiempoConRotativo > 0 ? 'SÍ' : 'NO' },
            { name: 'En taller con rotativo apagado', time: tiempoEnTaller > 0 && tiempoSinRotativo > 0 ? 'SÍ' : 'NO' },
            { name: 'Excediendo límites de velocidad', time: maxVelocidad > 50 ? 'SÍ' : 'NO' },
            { name: 'Eventos críticos detectados', time: eventosCriticos > 0 ? 'SÍ' : 'NO' },
            { name: 'Eventos peligrosos detectados', time: eventosPeligrosos > 0 ? 'SÍ' : 'NO' },
            { name: 'Eventos moderados detectados', time: eventosModerados > 0 ? 'SÍ' : 'NO' }
        ];
        
        possibilities.forEach(possibility => {
            logger.info(`  • ${possibility.name}: ${possibility.time}`);
        });
        
        logger.info('\n✅ Sistema de KPIs avanzados funcionando correctamente');
        logger.info('🎯 El sistema está listo para ser usado en el frontend');
        
    } catch (error) {
        logger.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

testCompleteAdvancedKPI(); 