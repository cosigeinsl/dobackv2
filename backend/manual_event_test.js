const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');

async function manualEventTest() {
    const prisma = new PrismaClient();
    
    try {
        logger.info('🧪 Test manual de generación de eventos\n');
        
        // 1. Obtener la última sesión
        const session = await prisma.session.findFirst({
            orderBy: { createdAt: 'desc' }
        });
        
        if (!session) {
            logger.info('❌ No hay sesiones');
            return;
        }
        
        logger.info('📊 Sesión:', session.id);
        logger.info('📊 Vehículo:', session.vehicleId);
        
        // 2. Obtener todos los datos necesarios
        const [stabilityData, gpsData, canData] = await Promise.all([
            prisma.stabilityData.findMany({
                where: { sessionId: session.id },
                orderBy: { timestamp: 'asc' }
            }),
            prisma.gPSData.findMany({
                where: { sessionId: session.id },
                orderBy: { timestamp: 'asc' }
            }),
            prisma.cANData.findMany({
                where: { sessionId: session.id },
                orderBy: { timestamp: 'asc' }
            })
        ]);
        
        logger.info('📈 Datos cargados:');
        logger.info('   - Stability:', stabilityData.length);
        logger.info('   - GPS:', gpsData.length);
        logger.info('   - CAN:', canData.length);
        
        // 3. Filtrar puntos críticos (SI < 50%)
        const criticalPoints = stabilityData.filter(point => {
            const si = point.si;
            return typeof si === 'number' && !isNaN(si) && si >= 0 && si <= 1 && si < 0.5;
        });
        
        logger.info('\n🎯 Puntos críticos (SI < 50%):', criticalPoints.length);
        
        if (criticalPoints.length === 0) {
            logger.info('❌ No hay puntos críticos, no se pueden generar eventos');
            return;
        }
        
        // 4. Crear mapas para búsqueda rápida
        const gpsMap = new Map();
        gpsData.forEach(p => gpsMap.set(p.timestamp.toISOString(), p));
        
        const canMap = new Map();
        canData.forEach(p => canMap.set(p.timestamp.toISOString(), p));
        
        logger.info('\n🔍 Analizando primeros 3 puntos críticos...');
        
        let validEvents = 0;
        let filteredEvents = 0;
        
        // 5. Analizar los primeros puntos críticos
        for (let i = 0; i < Math.min(3, criticalPoints.length); i++) {
            const point = criticalPoints[i];
            
            logger.info(`\n--- Punto ${i + 1} ---`);
            logger.info('Timestamp:', point.timestamp.toISOString());
            logger.info('SI:', (point.si * 100).toFixed(1) + '%');
            logger.info('Roll:', point.roll?.toFixed(2) + '°');
            logger.info('AY:', point.ay?.toFixed(2) + ' m/s²');
            
            // Buscar GPS exacto o cercano
            const pointTime = point.timestamp.getTime();
            let gps = gpsMap.get(point.timestamp.toISOString());
            
            if (!gps) {
                // Buscar GPS cercano (±5 segundos)
                for (const [timestamp, gpsPoint] of gpsMap) {
                    const gpsTime = new Date(timestamp).getTime();
                    const diff = Math.abs(pointTime - gpsTime);
                    if (diff < 5000) {
                        gps = gpsPoint;
                        logger.info('GPS cercano encontrado (diff:', diff + 'ms)');
                        break;
                    }
                }
            } else {
                logger.info('GPS exacto encontrado');
            }
            
            if (!gps) {
                logger.info('❌ Sin GPS - FILTRADO');
                filteredEvents++;
                continue;
            }
            
            logger.info('GPS:', gps.latitude.toFixed(6), gps.longitude.toFixed(6));
            logger.info('Velocidad GPS:', gps.speed || 'N/A');
            
            // Buscar CAN exacto o cercano
            let can = canMap.get(point.timestamp.toISOString());
            
            if (!can) {
                // Buscar CAN cercano (±5 segundos)
                for (const [timestamp, canPoint] of canMap) {
                    const canTime = new Date(timestamp).getTime();
                    const diff = Math.abs(pointTime - canTime);
                    if (diff < 5000) {
                        can = canPoint;
                        logger.info('CAN cercano encontrado (diff:', diff + 'ms)');
                        break;
                    }
                }
            } else {
                logger.info('CAN exacto encontrado');
            }
            
            if (!can) {
                logger.info('❌ Sin CAN - FILTRADO');
                filteredEvents++;
                continue;
            }
            
            logger.info('CAN RPM:', can.engineRPM);
            logger.info('CAN Rotativo:', can.rotativo);
            logger.info('CAN Speed:', can.vehicleSpeed);
            
            // Verificar filtros
            const motorOn = can.engineRPM > 0;
            const rotativoActive = can.rotativo;
            const minSpeed = (gps.speed || 0) >= 5;
            
            logger.info('\n🔍 Verificando filtros:');
            logger.info('   - Motor encendido (RPM > 0):', motorOn ? '✅' : '❌');
            logger.info('   - Rotativo activo:', rotativoActive ? '✅' : '❌');
            logger.info('   - Velocidad mínima (≥5):', minSpeed ? '✅' : '❌');
            
            if (!motorOn || !rotativoActive || !minSpeed) {
                logger.info('🚫 FILTRADO por contexto');
                filteredEvents++;
                continue;
            }
            
            logger.info('🎉 EVENTO VÁLIDO - debería generarse');
            validEvents++;
        }
        
        logger.info('\n📊 RESUMEN:');
        logger.info('   - Puntos críticos totales:', criticalPoints.length);
        logger.info('   - Eventos válidos (primeros 3):', validEvents);
        logger.info('   - Eventos filtrados (primeros 3):', filteredEvents);
        
        // 6. Si hay eventos válidos, probar generación real
        if (validEvents > 0) {
            logger.info('\n🚀 Probando generación real de eventos...');
            
            // Importar y ejecutar el generador real
            const StabilityEventService = require('./src/services/StabilityEventService.ts');
            
            if (StabilityEventService && StabilityEventService.generateStabilityEvents) {
                const events = StabilityEventService.generateStabilityEvents(
                    stabilityData,
                    gpsData,
                    canData,
                    session.id
                );
                
                logger.info('✅ Eventos generados:', events.length);
                
                if (events.length > 0) {
                    logger.info('📋 Primer evento:');
                    logger.info('   - Nivel:', events[0].level);
                    logger.info('   - Tipos:', events[0].tipos);
                    logger.info('   - SI%:', events[0].perc);
                }
            }
        }
        
    } catch (error) {
        logger.error('💥 Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

manualEventTest(); 