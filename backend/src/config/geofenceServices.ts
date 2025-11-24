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
        console.log('========================================');
        console.log('INICIANDO initializeGeofenceServices');
        console.log('========================================');
        logger.info('Inicializando servicios de geocercas...');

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
        
        if (error) {
            if (error instanceof Error) {
                console.error('Tipo: Error');
                console.error('Mensaje:', error.message);
                console.error('Nombre:', error.name);
                if (error.stack) {
                    console.error('Stack trace:');
                    console.error(error.stack);
                }
            } else {
                console.error('Tipo:', typeof error);
                console.error('Valor:', error);
                console.error('Constructor:', error?.constructor?.name);
            }
            
            // Propiedades adicionales
            if (error.code) console.error('Código:', error.code);
            if (error.errno) console.error('Errno:', error.errno);
            if (error.syscall) console.error('Syscall:', error.syscall);
            if (error.path) console.error('Path:', error.path);
        } else {
            console.error('ERROR ES NULL O UNDEFINED');
        }
        
        console.error('========================================');
        
        // También usar logger para consistencia
        logger.error('❌ Error inicializando servicios de geocercas');
        if (error instanceof Error) {
            logger.error(`   Mensaje: ${error.message}`);
            logger.error(`   Nombre: ${error.name}`);
            if (error.stack) {
                const stackLines = error.stack.split('\n');
                stackLines.slice(0, 10).forEach((line: string) => {
                    logger.error(`   ${line}`);
                });
            }
        } else {
            logger.error(`   Error: ${String(error)}`);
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
