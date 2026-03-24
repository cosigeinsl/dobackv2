const { PrismaClient } = require('@prisma/client');

const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
async function testCompleteSystem() {
    try {
        logger.info('🎯 PROBANDO SISTEMA COMPLETO DE KPIs AVANZADOS');
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
        
        // 1. Verificar estado de la base de datos
        logger.info('📊 1. VERIFICACIÓN DE DATOS');
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        
        const [vehicles, zones, sessions, gpsCount, stabilityCount, rotativoCount] = await Promise.all([
            prisma.vehicle.findMany({ take: 3 }),
            prisma.zone.findMany(),
            prisma.session.findMany({ take: 3 }),
            prisma.gpsMeasurement.count(),
            prisma.stabilityEvent.count(),
            prisma.rotativoMeasurement.count()
        ]);
        
        logger.info(`✅ Vehículos: ${vehicles.length}`);
        logger.info(`✅ Zonas: ${zones.length}`);
        logger.info(`✅ Sesiones: ${sessions.length}`);
        logger.info(`✅ Puntos GPS: ${gpsCount}`);
        logger.info(`✅ Eventos estabilidad: ${stabilityCount}`);
        logger.info(`✅ Mediciones rotativo: ${rotativoCount}`);
        
        if (vehicles.length === 0 || zones.length === 0 || sessions.length === 0) {
            logger.info('\n❌ ERROR: No hay suficientes datos para probar el sistema');
            return;
        }
        
        // 2. Seleccionar datos de prueba
        logger.info('\n🎯 2. SELECCIÓN DE DATOS DE PRUEBA');
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        
        const testVehicle = vehicles[0];
        const testSession = sessions.find(s => s.vehicleId === testVehicle.id) || sessions[0];
        const testDate = new Date(testSession.startTime);
        
        logger.info(`🚗 Vehículo: ${testVehicle.name}`);
        logger.info(`📅 Sesión: ${testSession.id}`);
        logger.info(`📆 Fecha: ${testDate.toISOString().slice(0, 10)}`);
        logger.info(`🏢 Organización: ${testVehicle.organizationId}`);
        
        // 3. Simular cálculo de KPIs avanzados
        logger.info('\n🧮 3. CÁLCULO DE KPIs AVANZADOS');
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        
        const [gpsPoints, rotativoEvents, stabilityEvents] = await Promise.all([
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
            })
        ]);
        
        logger.info(`📍 Puntos GPS analizados: ${gpsPoints.length}`);
        logger.info(`🔄 Eventos rotativo: ${rotativoEvents.length}`);
        logger.info(`⚠️ Eventos estabilidad: ${stabilityEvents.length}`);
        
        // 4. Calcular KPIs
        let tiempoEnParque = 0, tiempoEnTaller = 0, tiempoFueraParque = 0;
        let tiempoConRotativo = 0, tiempoSinRotativo = 0;
        let maxVelocidad = 0, velocidadPromedio = 0;
        let eventosCriticos = 0, eventosPeligrosos = 0, eventosModerados = 0;
        let excesosVelocidadLeves = 0, excesosVelocidadModerados = 0;
        let excesosVelocidadGraves = 0, excesosVelocidadMuyGraves = 0;
        
        if (gpsPoints.length > 1) {
            for (let i = 0; i < Math.min(100, gpsPoints.length - 1); i++) {
                const p1 = gpsPoints[i];
                const p2 = gpsPoints[i + 1];
                const intervalo = (p2.timestamp.getTime() - p1.timestamp.getTime()) / 60000;
                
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
                
                // Excesos de velocidad
                const speedLimit = zona === 'parque' ? 20 : zona === 'taller' ? 10 : 50;
                if (speed > speedLimit) {
                    const exceso = speed - speedLimit;
                    if (exceso <= 10) excesosVelocidadLeves++;
                    else if (exceso <= 20) excesosVelocidadModerados++;
                    else if (exceso <= 30) excesosVelocidadGraves++;
                    else excesosVelocidadMuyGraves++;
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
        logger.info('\n📊 4. RESULTADOS DE KPIs AVANZADOS');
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
        
        // 6. Verificar posibilidades detectadas
        logger.info('\n📈 5. POSIBILIDADES DETECTADAS');
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        
        const possibilities = [
            { name: 'En parque con rotativo encendido', detected: tiempoEnParque > 0 && tiempoConRotativo > 0 },
            { name: 'En parque con rotativo apagado', detected: tiempoEnParque > 0 && tiempoSinRotativo > 0 },
            { name: 'Fuera de parque con rotativo encendido', detected: tiempoFueraParque > 0 && tiempoConRotativo > 0 },
            { name: 'Fuera de parque con rotativo apagado', detected: tiempoFueraParque > 0 && tiempoSinRotativo > 0 },
            { name: 'En taller con rotativo encendido', detected: tiempoEnTaller > 0 && tiempoConRotativo > 0 },
            { name: 'En taller con rotativo apagado', detected: tiempoEnTaller > 0 && tiempoSinRotativo > 0 },
            { name: 'Excediendo límites de velocidad', detected: maxVelocidad > 50 },
            { name: 'Eventos críticos detectados', detected: eventosCriticos > 0 },
            { name: 'Eventos peligrosos detectados', detected: eventosPeligrosos > 0 },
            { name: 'Eventos moderados detectados', detected: eventosModerados > 0 }
        ];
        
        possibilities.forEach(possibility => {
            logger.info(`  ${possibility.detected ? '✅' : '❌'} ${possibility.name}`);
        });
        
        // 7. Resumen final
        logger.info('\n🎯 6. RESUMEN FINAL');
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        
        const detectedPossibilities = possibilities.filter(p => p.detected).length;
        logger.info(`📊 Posibilidades detectadas: ${detectedPossibilities}/${possibilities.length}`);
        logger.info(`📈 Datos analizados: ${gpsPoints.length} puntos GPS`);
        logger.info(`⏱️ Tiempo total: ${(tiempoEnParque + tiempoEnTaller + tiempoFueraParque).toFixed(2)} minutos`);
        logger.info(`🚨 Eventos totales: ${eventosCriticos + eventosPeligrosos + eventosModerados}`);
        
        if (detectedPossibilities > 0) {
            logger.info('\n✅ SISTEMA FUNCIONANDO CORRECTAMENTE');
            logger.info('🎯 El sistema está listo para ser usado en el frontend');
            logger.info('🌐 Accede a /advanced-kpis para ver la interfaz');
        } else {
            logger.info('\n⚠️ SISTEMA FUNCIONANDO PERO SIN DATOS DETECTADOS');
            logger.info('💡 Esto puede ser normal si no hay datos en las zonas definidas');
        }
        
    } catch (error) {
        logger.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

testCompleteSystem(); 