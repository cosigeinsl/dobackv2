import { PrismaClient } from '@prisma/client';
import { GeofenceRuleController } from '../controllers/geofenceRuleController';
import { RealTimeGeofenceController } from '../controllers/realTimeGeofenceController';
import { createGeofenceRulesRouter } from '../routes/geofenceRules';
import { createRealTimeGeofenceRouter } from '../routes/realTimeGeofence';
import { GeofenceRuleEngine } from '../services/GeofenceRuleEngine';
import { RealTimeGeofenceService } from '../services/RealTimeGeofenceService';
import { WebSocketGeofenceService } from '../services/WebSocketGeofenceService';
import { logger } from '../utils/logger';

// Instancias globales de servicios de geocercas
let geofenceRuleEngine: GeofenceRuleEngine;
let geofenceRuleController: GeofenceRuleController;
let realTimeGeofenceController: RealTimeGeofenceController;
let realTimeGeofenceService: RealTimeGeofenceService;
let webSocketGeofenceService: WebSocketGeofenceService;
let geofenceRulesRouter: any;
let realTimeGeofenceRouter: any;

export const initializeGeofenceServices = (prisma: PrismaClient) => {
    try {
        logger.info('Inicializando servicios de geocercas...');

        // 1. Inicializar servicio base de geocercas
        realTimeGeofenceService = new RealTimeGeofenceService(prisma);

        // 2. Inicializar controladores (no necesitan motor de reglas para funcionar)
        geofenceRuleController = new GeofenceRuleController(prisma);
        realTimeGeofenceController = new RealTimeGeofenceController(prisma);

        // 3. Crear routers usando las funciones factory (evita dependencias circulares)
        geofenceRulesRouter = createGeofenceRulesRouter(geofenceRuleController);
        realTimeGeofenceRouter = createRealTimeGeofenceRouter(realTimeGeofenceController);

        logger.info('✅ Servicios básicos de geocercas inicializados correctamente');
        logger.info('ℹ️ Motor de reglas y WebSocket se inicializarán cuando el servidor HTTP esté disponible');

        return {
            realTimeGeofenceService,
            geofenceRuleController,
            realTimeGeofenceController,
            geofenceRulesRouter,
            realTimeGeofenceRouter
        };
    } catch (error: any) {
        logger.error('❌ Error inicializando servicios de geocercas:');
        logger.error('   Mensaje:', error?.message || 'Error desconocido');
        logger.error('   Tipo:', error?.constructor?.name || typeof error);
        if (error?.stack) {
            logger.error('   Stack trace:', error.stack);
        }
        if (error?.code) {
            logger.error('   Código:', error.code);
        }
        // No lanzar error para no bloquear el inicio del servidor
        logger.warn('⚠️ Continuando sin algunos servicios de geocercas');
        return null;
    }
};

export const getGeofenceServices = () => {
    if (!geofenceRuleController || !realTimeGeofenceController) {
        logger.warn('⚠️ Servicios de geocercas no completamente inicializados');
        return null;
    }

    return {
        geofenceRuleEngine,
        geofenceRuleController,
        realTimeGeofenceController,
        realTimeGeofenceService,
        webSocketGeofenceService,
        geofenceRulesRouter,
        realTimeGeofenceRouter
    };
};
