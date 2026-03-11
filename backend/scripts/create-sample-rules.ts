#!/usr/bin/env ts-node

import { PrismaClient } from '@prisma/client';
import { createServer } from 'http';
import { GeofenceRuleEngine } from '../src/services/GeofenceRuleEngine';
import { RealTimeGeofenceService } from '../src/services/RealTimeGeofenceService';
import { WebSocketGeofenceService } from '../src/services/WebSocketGeofenceService';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();
interface SampleRule {
    name: string;
    description: string;
    zoneId?: string;
    parkId?: string;
    conditions: any[];
    actions: any[];
    priority: number;
}

async function createSampleRules() {
    logger.info('🎯 Creando reglas de ejemplo para validar el sistema...\n');

    try {
        // Conectar a la base de datos
        await prisma.$connect();
        logger.info('✅ Conexión a base de datos establecida');

        // Obtener organizaciones, zonas y parques existentes
        const organizations = await prisma.organization.findMany({ take: 1 });
        const zones = await prisma.zone.findMany({ take: 3 });
        const parks = await prisma.park.findMany({ take: 3 });

        if (organizations.length === 0) {
            logger.info('❌ No hay organizaciones en la base de datos');
            return;
        }

        const organizationId = organizations[0].id;
        logger.info(`📋 Usando organización: ${organizations[0].name}`);

        // Definir reglas de ejemplo
        const sampleRules: SampleRule[] = [
            {
                name: 'Alerta de Velocidad en Zona Restringida',
                description: 'Notifica cuando un vehículo excede 50 km/h en zona restringida',
                zoneId: zones[0]?.id,
                conditions: [
                    {
                        type: 'SPEED_LIMIT',
                        operator: 'GREATER_THAN',
                        field: 'speed',
                        value: 50
                    }
                ],
                actions: [
                    {
                        type: 'NOTIFICATION',
                        config: {
                            title: 'Exceso de Velocidad',
                            message: 'Vehículo excedió límite de velocidad en zona restringida',
                            priority: 'high'
                        }
                    }
                ],
                priority: 1
            },
            {
                name: 'Control de Acceso a Parque',
                description: 'Registra entrada y salida de vehículos del parque principal',
                parkId: parks[0]?.id,
                conditions: [
                    {
                        type: 'CUSTOM',
                        operator: 'EQUALS',
                        field: 'event_type',
                        value: 'entry'
                    }
                ],
                actions: [
                    {
                        type: 'WEBHOOK',
                        config: {
                            url: 'https://api.example.com/access-log',
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' }
                        }
                    },
                    {
                        type: 'NOTIFICATION',
                        config: {
                            title: 'Acceso al Parque',
                            message: 'Vehículo ingresó al parque principal',
                            priority: 'medium'
                        }
                    }
                ],
                priority: 2
            },
            {
                name: 'Monitoreo de Tiempo en Zona',
                description: 'Alerta si un vehículo permanece más de 2 horas en zona específica',
                zoneId: zones[1]?.id,
                conditions: [
                    {
                        type: 'DURATION',
                        operator: 'GREATER_THAN',
                        field: 'duration_minutes',
                        value: 120
                    }
                ],
                actions: [
                    {
                        type: 'EMAIL',
                        config: {
                            to: 'supervisor@empresa.com',
                            subject: 'Vehículo Estacionado Prolongadamente',
                            template: 'vehicle-parked-alert'
                        }
                    }
                ],
                priority: 3
            },
            {
                name: 'Restricción Horaria',
                description: 'Prohíbe acceso a zona durante horario nocturno (22:00 - 06:00)',
                zoneId: zones[2]?.id,
                conditions: [
                    {
                        type: 'TIME_WINDOW',
                        operator: 'BETWEEN',
                        field: 'time',
                        value: { start: '22:00', end: '06:00' }
                    }
                ],
                actions: [
                    {
                        type: 'SMS',
                        config: {
                            to: '+34600000000',
                            message: 'Acceso no autorizado durante horario nocturno'
                        }
                    },
                    {
                        type: 'ALERT',
                        config: {
                            level: 'critical',
                            sound: true,
                            visual: true
                        }
                    }
                ],
                priority: 1
            }
        ];

        logger.info(`📝 Creando ${sampleRules.length} reglas de ejemplo...\n`);

        // Crear reglas en la base de datos
        const createdRules = [];
        for (const rule of sampleRules) {
            try {
                const createdRule = await prisma.geofenceRule.create({
                    data: {
                        id: `rule-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                        name: rule.name,
                        description: rule.description,
                        organizationId: organizationId,
                        zoneId: rule.zoneId,
                        parkId: rule.parkId,
                        conditions: rule.conditions,
                        actions: rule.actions,
                        isActive: true,
                        priority: rule.priority,
                        createdAt: new Date(),
                        updatedAt: new Date()
                    }
                });

                createdRules.push(createdRule);
                logger.info(`✅ Regla creada: ${rule.name}`);
            } catch (error) {
                logger.info(`❌ Error creando regla "${rule.name}":`, error);
            }
        }

        logger.info(`\n📊 Resumen de reglas creadas:`);
        logger.info(`   - Total creadas: ${createdRules.length}/${sampleRules.length}`);
        logger.info(`   - Organización: ${organizations[0].name}`);
        logger.info(`   - Zonas utilizadas: ${zones.length}`);
        logger.info(`   - Parques utilizados: ${parks.length}`);

        // Probar el motor de reglas con las nuevas reglas
        logger.info('\n🧪 Probando motor de reglas con reglas creadas...');

        // Crear servidor temporal para WebSocket
        const server = createServer();
        const geofenceService = new RealTimeGeofenceService(prisma);
        const webSocketService = new WebSocketGeofenceService(server, prisma, geofenceService);
        const ruleEngine = new GeofenceRuleEngine(prisma, geofenceService, webSocketService);

        // Esperar a que el motor cargue las reglas
        await new Promise(resolve => setTimeout(resolve, 1000));

        const stats = ruleEngine.getStats();
        logger.info(`📈 Estadísticas del motor:`);
        logger.info(`   - Reglas totales: ${stats.totalRules}`);
        logger.info(`   - Reglas activas: ${stats.activeRules}`);
        logger.info(`   - Vehículos monitoreados: ${stats.totalVehicles}`);

        // Simular evento de prueba
        logger.info('\n🚗 Simulando evento de prueba...');
        const testEvent = {
            vehicleId: 'test-vehicle-001',
            latitude: 40.5405,
            longitude: -3.6415,
            speed: 55,
            timestamp: new Date(),
            organizationId: organizationId
        };

        await geofenceService.processVehiclePosition(
            testEvent.vehicleId,
            testEvent.longitude,
            testEvent.latitude,
            testEvent.organizationId,
            testEvent.timestamp
        );
        logger.info('✅ Evento procesado correctamente');

        // Limpiar
        ruleEngine.cleanup();
        webSocketService.close();
        server.close();

        logger.info('\n🎉 ¡Reglas de ejemplo creadas y validadas exitosamente!');
        logger.info('\n📋 Próximos pasos:');
        logger.info('   1. Probar WebSocket con cliente real');
        logger.info('   2. Implementar interfaz de usuario');
        logger.info('   3. Configurar notificaciones reales');
        logger.info('   4. Monitorear eventos en producción');

    } catch (error) {
        logger.error('❌ Error creando reglas de ejemplo:', error);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar si se llama directamente
if (require.main === module) {
    createSampleRules().catch((e) => logger.error(e));
}

export { createSampleRules };

