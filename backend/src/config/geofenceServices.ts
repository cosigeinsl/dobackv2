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
        logger.info('   Paso 1: Creando RealTimeGeofenceService...');
        realTimeGeofenceService = new RealTimeGeofenceService(prisma);
        logger.info('   ✅ RealTimeGeofenceService creado');

        // 2. Inicializar controladores (no necesitan motor de reglas para funcionar)
        logger.info('   Paso 2: Creando GeofenceRuleController...');
        geofenceRuleController = new GeofenceRuleController(prisma);
        logger.info('   ✅ GeofenceRuleController creado');

        logger.info('   Paso 3: Creando RealTimeGeofenceController...');
        realTimeGeofenceController = new RealTimeGeofenceController(prisma);
        logger.info('   ✅ RealTimeGeofenceController creado');

        // 3. Crear routers usando las funciones factory (evita dependencias circulares)
        logger.info('   Paso 4: Creando geofenceRulesRouter...');
        geofenceRulesRouter = createGeofenceRulesRouter(geofenceRuleController);
        logger.info('   ✅ geofenceRulesRouter creado');

        logger.info('   Paso 5: Creando realTimeGeofenceRouter...');
        realTimeGeofenceRouter = createRealTimeGeofenceRouter(realTimeGeofenceController);
        logger.info('   ✅ realTimeGeofenceRouter creado');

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
        logger.error('❌ Error inicializando servicios de geocercas');
        
        // Log completo del error usando console.error también para asegurar que se vea
        const errorMessage = error?.message || String(error);
        const errorName = error?.name || error?.constructor?.name || typeof error;
        const errorStack = error?.stack || 'No stack trace disponible';
        
        logger.error(`   Mensaje: ${errorMessage}`);
        logger.error(`   Nombre: ${errorName}`);
        logger.error(`   Stack trace completo:`);
        
        // También usar console.error para asegurar que se vea
        console.error('❌ ERROR EN GEOCERCAS:', errorMessage);
        console.error('Stack:', errorStack);
        
        // Log stack trace línea por línea
        if (errorStack && errorStack !== 'No stack trace disponible') {
            const stackLines = errorStack.split('\n');
            stackLines.slice(0, 15).forEach((line: string) => {
                logger.error(`      ${line}`);
            });
        }
        
        // Log adicional de propiedades
        if (error?.code) {
            logger.error(`   Código: ${error.code}`);
        }
        if (error?.errno) {
            logger.error(`   Errno: ${error.errno}`);
        }
        if (error?.syscall) {
            logger.error(`   Syscall: ${error.syscall}`);
        }
        
        // Si no es una instancia de Error, loguear el objeto completo
        if (!(error instanceof Error)) {
            try {
                logger.error(`   Error completo: ${JSON.stringify(error, Object.getOwnPropertyNames(error), 2)}`);
            } catch (e) {
                logger.error(`   Error (no serializable): ${String(error)}`);
            }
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
