/**
 * 🧪 TEST CON SESIÓN INESTABLE
 */

import { eventDetectorV2 } from '../../backend/src/services/eventDetectorV2';
import { PrismaClient } from '@prisma/client';

const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

async function main() {
    logger.info('╔════════════════════════════════════════════════════════════════════════════╗');
    logger.info('║              🧪 TEST DETECTOR V2 - SESIÓN INESTABLE                        ║');
    logger.info('╚════════════════════════════════════════════════════════════════════════════╝\n');
    
    // Mejor candidata con más eventos
    const sessionId = '6a64b156-5c18-46b8-be49-1165122310a2';
    
    logger.info(`📍 Sesión de prueba: ${sessionId}`);
    logger.info(`   SI mínimo: 11%`);
    logger.info(`   Mediciones inestables: 476`);
    logger.info(`   └─ Graves (SI<0.20): 6`);
    logger.info(`   └─ Moderadas (0.20-0.35): 51`);
    logger.info(`   └─ Leves (0.35-0.50): 419\n`);
    
    try {
        // Detectar eventos
        logger.info('🔍 Detectando eventos con sistema V2...\n');
        const eventos = await eventDetectorV2.detectarEventosSesionV2(sessionId);
        
        logger.info('╔════════════════════════════════════════════════════════════════════════════╗');
        logger.info('║                           📊 RESULTADOS                                    ║');
        logger.info('╚════════════════════════════════════════════════════════════════════════════╝\n');
        
        logger.info(`✅ Total eventos detectados: ${eventos.length}\n`);
        
        if (eventos.length === 0) {
            logger.info('⚠️  No se detectaron eventos.');
            logger.info('   Posibles causas:');
            logger.info('   1. Ventana temporal no captura mediciones inestables');
            logger.info('   2. Mediciones inestables no cumplen criterios de tipo');
            logger.info('   3. Eventos filtrados por falta de GPS\n');
            await prisma.$disconnect();
            return;
        }
        
        // Por tipo
        const porTipo = eventos.reduce((acc: any, e) => {
            acc[e.tipo] = (acc[e.tipo] || 0) + 1;
            return acc;
        }, {});
        
        logger.info('📊 Por TIPO:');
        Object.entries(porTipo).forEach(([tipo, count]) => {
            const porcentaje = ((count as number) / eventos.length * 100).toFixed(1);
            logger.info(`   ${tipo.padEnd(35, ' ')} ${String(count).padStart(5, ' ')} (${porcentaje}%)`);
        });
        
        // Por severidad
        const porSeveridad = eventos.reduce((acc: any, e) => {
            acc[e.severidad] = (acc[e.severidad] || 0) + 1;
            return acc;
        }, {});
        
        logger.info('\n📊 Por SEVERIDAD (basada en SI):');
        Object.entries(porSeveridad).forEach(([sev, count]) => {
            const porcentaje = ((count as number) / eventos.length * 100).toFixed(1);
            const emoji = sev === 'GRAVE' ? '🔴' : sev === 'MODERADA' ? '🟠' : '🟡';
            logger.info(`   ${emoji} ${sev.padEnd(10, ' ')} ${String(count).padStart(5, ' ')} (${porcentaje}%)`);
        });
        
        // Análisis de SI
        logger.info('\n📈 Distribución de SI en eventos:');
        const siValues = eventos.map(e => e.si).sort((a, b) => a - b);
        logger.info(`   Mínimo:  ${(siValues[0] * 100).toFixed(1)}%`);
        logger.info(`   Máximo:  ${(siValues[siValues.length - 1] * 100).toFixed(1)}%`);
        logger.info(`   Promedio: ${(siValues.reduce((a, b) => a + b, 0) / siValues.length * 100).toFixed(1)}%`);
        
        // Mostrar ejemplos de cada tipo
        logger.info('\n╔════════════════════════════════════════════════════════════════════════════╗');
        logger.info('║                         📋 EJEMPLOS DE EVENTOS                             ║');
        logger.info('╚════════════════════════════════════════════════════════════════════════════╝\n');
        
        const tiposUnicos = [...new Set(eventos.map(e => e.tipo))];
        
        for (const tipo of tiposUnicos) {
            const ejemplosTipo = eventos.filter(e => e.tipo === tipo);
            logger.info(`\n🎯 ${tipo} (${ejemplosTipo.length} eventos):`);
            logger.info('─'.repeat(80));
            
            // Mostrar 3 ejemplos: 1 de cada severidad si hay
            const ejemploPorSeveridad = new Map();
            ['GRAVE', 'MODERADA', 'LEVE'].forEach(sev => {
                const ejemplo = ejemplosTipo.find(e => e.severidad === sev);
                if (ejemplo) ejemploPorSeveridad.set(sev, ejemplo);
            });
            
            let idx = 1;
            ejemploPorSeveridad.forEach((e, sev) => {
                const emoji = sev === 'GRAVE' ? '🔴' : sev === 'MODERADA' ? '🟠' : '🟡';
                logger.info(`\n${idx}. ${emoji} ${e.severidad}`);
                logger.info(`   ${e.descripcion}`);
                logger.info(`   Timestamp: ${e.timestamp.toISOString()}`);
                logger.info(`   GPS: ${e.lat ? `${e.lat.toFixed(6)}, ${e.lon?.toFixed(6)}` : '❌ Sin GPS'}`);
                if (e.speed) logger.info(`   Velocidad: ${e.speed.toFixed(1)} km/h`);
                idx++;
            });
        }
        
        // Preguntar si guardar
        logger.info('\n╔════════════════════════════════════════════════════════════════════════════╗');
        logger.info('║                          💾 GUARDAR EN BD                                  ║');
        logger.info('╚════════════════════════════════════════════════════════════════════════════╝\n');
        
        logger.info(`📊 Se detectaron ${eventos.length} eventos.`);
        logger.info(`   Por tipo:`, porTipo);
        logger.info(`   Por severidad:`, porSeveridad);
        logger.info(`\n💡 Para guardar en BD, ejecutar:`);
        logger.info(`   const guardados = await eventDetectorV2.guardarEventosV2(eventos);`);
        
    } catch (error: any) {
        logger.error('\n❌ Error:', error.message);
        logger.error(error.stack);
    } finally {
        await prisma.$disconnect();
    }
}

main();

