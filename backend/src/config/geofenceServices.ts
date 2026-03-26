import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

// Tipos y funciones importadas dinámicamente
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyConstructor = new (...args: any[]) => unknown;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyFactory = (...args: any[]) => unknown;
let GeofenceRuleController: AnyConstructor | undefined;
let RealTimeGeofenceController: AnyConstructor | undefined;
let createGeofenceRulesRouter: AnyFactory | undefined;
let createRealTimeGeofenceRouter: AnyFactory | undefined;
let RealTimeGeofenceService: AnyConstructor | undefined;

// Instancias globales de servicios de geocercas
let geofenceRuleEngine: unknown;
let geofenceRuleController: unknown;
let realTimeGeofenceController: unknown;
let realTimeGeofenceService: unknown;
let webSocketGeofenceService: unknown;
let geofenceRulesRouter: unknown;
let realTimeGeofenceRouter: unknown;

export const initializeGeofenceServices = async (prisma: PrismaClient) => {
    try {
        // Cargar módulos dinámicamente para evitar errores durante la importación
        const GeofenceRuleControllerModule = await import('../controllers/geofenceRuleController').catch((err) => {
            logger.error('Error importando geofenceRuleController:', err);
            throw err;
        });
        
        const RealTimeGeofenceControllerModule = await import('../controllers/realTimeGeofenceController').catch((err) => {
            logger.error('Error importando realTimeGeofenceController:', err);
            throw err;
        });
        
        const geofenceRulesModule = await import('../routes/geofenceRules').catch((err) => {
            logger.error('Error importando geofenceRules:', err);
            throw err;
        });
        
        const realTimeGeofenceModule = await import('../routes/realTimeGeofence').catch((err) => {
            logger.error('Error importando realTimeGeofence:', err);
            throw err;
        });
        
        const RealTimeGeofenceServiceModule = await import('../services/RealTimeGeofenceService').catch((err) => {
            logger.error('Error importando RealTimeGeofenceService:', err);
            throw err;
        });

        GeofenceRuleController = GeofenceRuleControllerModule.GeofenceRuleController;
        RealTimeGeofenceController = RealTimeGeofenceControllerModule.RealTimeGeofenceController;
        createGeofenceRulesRouter = geofenceRulesModule.createGeofenceRulesRouter;
        createRealTimeGeofenceRouter = realTimeGeofenceModule.createRealTimeGeofenceRouter;
        RealTimeGeofenceService = RealTimeGeofenceServiceModule.RealTimeGeofenceService;

        // Inicializar servicio base de geocercas
        realTimeGeofenceService = new RealTimeGeofenceService(prisma);

        // Inicializar controladores
        geofenceRuleController = new GeofenceRuleController(prisma);
        realTimeGeofenceController = new RealTimeGeofenceController(prisma);

        // Crear routers usando las funciones factory
        geofenceRulesRouter = createGeofenceRulesRouter(geofenceRuleController);
        realTimeGeofenceRouter = createRealTimeGeofenceRouter(realTimeGeofenceController);

        logger.info('✅ Servicios básicos de geocercas inicializados');

        return {
            realTimeGeofenceService,
            geofenceRuleController,
            realTimeGeofenceController,
            geofenceRulesRouter,
            realTimeGeofenceRouter
        };
    } catch (error: unknown) {
        logger.error('❌ Error inicializando servicios de geocercas:', (error as Error)?.message || String(error));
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
