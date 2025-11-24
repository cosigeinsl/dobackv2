import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

// Tipos y funciones importadas dinámicamente
let GeofenceRuleController: any;
let RealTimeGeofenceController: any;
let createGeofenceRulesRouter: any;
let createRealTimeGeofenceRouter: any;
let RealTimeGeofenceService: any;

// Instancias globales de servicios de geocercas
let geofenceRuleEngine: any;
let geofenceRuleController: any;
let realTimeGeofenceController: any;
let realTimeGeofenceService: any;
let webSocketGeofenceService: any;
let geofenceRulesRouter: any;
let realTimeGeofenceRouter: any;

export const initializeGeofenceServices = async (prisma: PrismaClient) => {
    try {
        console.log('========================================');
        console.log('INICIANDO initializeGeofenceServices');
        console.log('========================================');
        logger.info('Inicializando servicios de geocercas...');

        // Cargar módulos dinámicamente para evitar errores durante la importación
        console.log('Cargando módulos dinámicamente...');
        logger.info('   Cargando módulos dinámicamente...');
        
        // Cargar módulos uno por uno para identificar cuál falla
        console.log('   Importando geofenceRuleController...');
        logger.info('   Importando geofenceRuleController...');
        const GeofenceRuleControllerModule = await import('../controllers/geofenceRuleController').catch((err) => {
            console.error('   ❌ Error importando geofenceRuleController:', err);
            logger.error('   ❌ Error importando geofenceRuleController:', err);
            throw err;
        });
        console.log('   ✅ geofenceRuleController importado');
        
        console.log('   Importando realTimeGeofenceController...');
        logger.info('   Importando realTimeGeofenceController...');
        const RealTimeGeofenceControllerModule = await import('../controllers/realTimeGeofenceController').catch((err) => {
            console.error('   ❌ Error importando realTimeGeofenceController:', err);
            logger.error('   ❌ Error importando realTimeGeofenceController:', err);
            throw err;
        });
        console.log('   ✅ realTimeGeofenceController importado');
        
        console.log('   Importando geofenceRules...');
        logger.info('   Importando geofenceRules...');
        const geofenceRulesModule = await import('../routes/geofenceRules').catch((err) => {
            console.error('   ❌ Error importando geofenceRules:', err);
            logger.error('   ❌ Error importando geofenceRules:', err);
            throw err;
        });
        console.log('   ✅ geofenceRules importado');
        
        console.log('   Importando realTimeGeofence...');
        logger.info('   Importando realTimeGeofence...');
        const realTimeGeofenceModule = await import('../routes/realTimeGeofence').catch((err) => {
            console.error('   ❌ Error importando realTimeGeofence:', err);
            logger.error('   ❌ Error importando realTimeGeofence:', err);
            throw err;
        });
        console.log('   ✅ realTimeGeofence importado');
        
        console.log('   Importando RealTimeGeofenceService...');
        logger.info('   Importando RealTimeGeofenceService...');
        const RealTimeGeofenceServiceModule = await import('../services/RealTimeGeofenceService').catch((err) => {
            console.error('   ❌ Error importando RealTimeGeofenceService:', err);
            logger.error('   ❌ Error importando RealTimeGeofenceService:', err);
            throw err;
        });
        console.log('   ✅ RealTimeGeofenceService importado');

        GeofenceRuleController = GeofenceRuleControllerModule.GeofenceRuleController;
        RealTimeGeofenceController = RealTimeGeofenceControllerModule.RealTimeGeofenceController;
        createGeofenceRulesRouter = geofenceRulesModule.createGeofenceRulesRouter;
        createRealTimeGeofenceRouter = realTimeGeofenceModule.createRealTimeGeofenceRouter;
        RealTimeGeofenceService = RealTimeGeofenceServiceModule.RealTimeGeofenceService;

        console.log('✅ Módulos cargados');
        logger.info('   ✅ Módulos cargados');

        // 1. Inicializar servicio base de geocercas
        console.log('Paso 1: Creando RealTimeGeofenceService...');
        logger.info('   Paso 1: Creando RealTimeGeofenceService...');
        realTimeGeofenceService = new RealTimeGeofenceService(prisma);
        console.log('✅ RealTimeGeofenceService creado');
        logger.info('   ✅ RealTimeGeofenceService creado');

        // 2. Inicializar controladores (no necesitan motor de reglas para funcionar)
        console.log('Paso 2: Creando GeofenceRuleController...');
        logger.info('   Paso 2: Creando GeofenceRuleController...');
        geofenceRuleController = new GeofenceRuleController(prisma);
        console.log('✅ GeofenceRuleController creado');
        logger.info('   ✅ GeofenceRuleController creado');

        console.log('Paso 3: Creando RealTimeGeofenceController...');
        logger.info('   Paso 3: Creando RealTimeGeofenceController...');
        realTimeGeofenceController = new RealTimeGeofenceController(prisma);
        console.log('✅ RealTimeGeofenceController creado');
        logger.info('   ✅ RealTimeGeofenceController creado');

        // 3. Crear routers usando las funciones factory (evita dependencias circulares)
        console.log('Paso 4: Creando geofenceRulesRouter...');
        logger.info('   Paso 4: Creando geofenceRulesRouter...');
        geofenceRulesRouter = createGeofenceRulesRouter(geofenceRuleController);
        console.log('✅ geofenceRulesRouter creado');
        logger.info('   ✅ geofenceRulesRouter creado');

        console.log('Paso 5: Creando realTimeGeofenceRouter...');
        logger.info('   Paso 5: Creando realTimeGeofenceRouter...');
        realTimeGeofenceRouter = createRealTimeGeofenceRouter(realTimeGeofenceController);
        console.log('✅ realTimeGeofenceRouter creado');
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
        // Usar console.error directamente para asegurar que se vea
        console.error('========================================');
        console.error('❌ ERROR INICIALIZANDO SERVICIOS DE GEOCERCAS');
        console.error('========================================');
        
        // Capturar toda la información posible del error
        const errorInfo: any = {
            type: typeof error,
            isError: error instanceof Error,
            value: error,
            stringified: String(error),
            json: JSON.stringify(error, Object.getOwnPropertyNames(error))
        };
        
        if (error) {
            if (error instanceof Error) {
                errorInfo.message = error.message;
                errorInfo.name = error.name;
                errorInfo.stack = error.stack;
                console.error('Tipo: Error');
                console.error('Mensaje:', error.message || '(sin mensaje)');
                console.error('Nombre:', error.name || '(sin nombre)');
                if (error.stack) {
                    console.error('Stack trace:');
                    console.error(error.stack);
                }
            } else {
                console.error('Tipo:', typeof error);
                console.error('Valor:', error);
                console.error('Constructor:', error?.constructor?.name);
                console.error('String:', String(error));
                console.error('JSON:', JSON.stringify(error, Object.getOwnPropertyNames(error)));
            }
            
            // Propiedades adicionales
            if (error.code) {
                errorInfo.code = error.code;
                console.error('Código:', error.code);
            }
            if (error.errno) {
                errorInfo.errno = error.errno;
                console.error('Errno:', error.errno);
            }
            if (error.syscall) {
                errorInfo.syscall = error.syscall;
                console.error('Syscall:', error.syscall);
            }
            if (error.path) {
                errorInfo.path = error.path;
                console.error('Path:', error.path);
            }
        } else {
            console.error('ERROR ES NULL O UNDEFINED');
        }
        
        console.error('========================================');
        
        // También usar logger para consistencia con toda la información
        logger.error('❌ Error inicializando servicios de geocercas', errorInfo);
        if (error instanceof Error) {
            logger.error(`   Mensaje: ${error.message || '(sin mensaje)'}`);
            logger.error(`   Nombre: ${error.name || '(sin nombre)'}`);
            if (error.stack) {
                const stackLines = error.stack.split('\n');
                stackLines.slice(0, 15).forEach((line: string) => {
                    logger.error(`   ${line}`);
                });
            } else {
                logger.error('   (sin stack trace)');
            }
        } else {
            logger.error(`   Error: ${String(error)}`);
            logger.error(`   Tipo: ${typeof error}`);
            logger.error(`   JSON: ${JSON.stringify(error, Object.getOwnPropertyNames(error))}`);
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
