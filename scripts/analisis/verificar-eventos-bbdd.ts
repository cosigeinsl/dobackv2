/**
 * Script para verificar eventos en la base de datos
 * Verifica que los eventos se guardaron correctamente con los nuevos campos
 * 
 * Uso: npx ts-node --esm scripts/analisis/verificar-eventos-bbdd.ts
 */

import { PrismaClient } from '@prisma/client';
import { fileURLToPath } from 'url';
import * as path from 'path';

const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

async function verificarEventos() {
    logger.info('\n🔍 Verificando eventos en la base de datos...\n');

    try {
        await prisma.$connect();
        logger.info('✅ Conectado a la base de datos\n');

        // 1. Verificar estructura de la tabla
        logger.info('📋 1. Verificando estructura de la tabla...\n');
        
        const columnas = await prisma.$queryRaw<Array<{ column_name: string; data_type: string }>>`
            SELECT column_name, data_type
            FROM information_schema.columns
            WHERE table_name = 'stability_events'
            ORDER BY ordinal_position
        `;

        logger.info('   Columnas encontradas:');
        columnas.forEach(col => {
            logger.info(`   - ${col.column_name} (${col.data_type})`);
        });

        // 2. Verificar constraint único
        logger.info('\n📋 2. Verificando constraints únicos...\n');
        
        const constraints = await prisma.$queryRaw<Array<{ constraint_name: string; constraint_type: string }>>`
            SELECT constraint_name, constraint_type
            FROM information_schema.table_constraints
            WHERE table_name = 'stability_events'
            AND constraint_type = 'UNIQUE'
        `;

        logger.info('   Constraints únicos:');
        constraints.forEach(cons => {
            logger.info(`   - ${cons.constraint_name} (${cons.constraint_type})`);
        });

        // 3. Estadísticas generales
        logger.info('\n📊 3. Estadísticas generales...\n');
        
        const totalEventos = await prisma.stability_events.count();
        const eventosConDedupeKey = await prisma.stability_events.count({
            where: { dedupeKey: { not: null } }
        });
        const eventosSinDedupeKey = await prisma.stability_events.count({
            where: { dedupeKey: null }
        });

        logger.info(`   Total de eventos: ${totalEventos}`);
        logger.info(`   Eventos con dedupeKey: ${eventosConDedupeKey} (${((eventosConDedupeKey / totalEventos) * 100).toFixed(2)}%)`);
        logger.info(`   Eventos sin dedupeKey: ${eventosSinDedupeKey} (${((eventosSinDedupeKey / totalEventos) * 100).toFixed(2)}%)`);

        // 4. Verificar eventos recientes (últimas 3 sesiones procesadas)
        logger.info('\n📋 4. Verificando eventos recientes (últimas 3 sesiones)...\n');
        
        const sesionesRecientes = await prisma.stability_events.groupBy({
            by: ['session_id'],
            _count: { id: true },
            orderBy: { session_id: 'desc' },
            take: 3
        });

        for (const sesion of sesionesRecientes) {
            const eventosSesion = await prisma.stability_events.findMany({
                where: { session_id: sesion.session_id },
                take: 5,
                orderBy: { timestamp: 'desc' }
            });

            logger.info(`   Sesión: ${sesion.session_id.substring(0, 8)}...`);
            logger.info(`   Total eventos: ${sesion._count.id}`);
            logger.info(`   Primeros 5 eventos:`);
            
            eventosSesion.forEach((evento, idx) => {
                const details = evento.details as any;
                logger.info(`   ${idx + 1}. ${evento.type} | SI: ${details?.si_clamped || 'N/A'} | Severidad: ${evento.severity}`);
                logger.info(`      - dedupeKey: ${evento.dedupeKey ? evento.dedupeKey.substring(0, 16) + '...' : 'NULL'}`);
                logger.info(`      - timestamp: ${evento.timestamp.toISOString()}`);
                if (details?.episodeStartTs && details?.episodeEndTs) {
                    const duracion = details.episodeEndTs - details.episodeStartTs;
                    logger.info(`      - Episodio: ${duracion}ms | SI min: ${details.siMin} | Tipos: ${details.types?.join(', ') || 'N/A'}`);
                }
                logger.info('');
            });
        }

        // 5. Verificar canonicalización
        logger.info('\n📋 5. Verificando canonicalización de tipos...\n');
        
        const eventosConTipos = await prisma.stability_events.findMany({
            where: {
                details: {
                    path: ['types'],
                    not: null
                }
            },
            take: 20,
            select: {
                type: true,
                details: true
            }
        });

        logger.info(`   Eventos con tipos canónicos: ${eventosConTipos.length}`);
        
        // Verificar que no hay redundancias
        let redundancias = 0;
        eventosConTipos.forEach(evento => {
            const details = evento.details as any;
            const types = details?.types || [];
            const typeStr = evento.type || '';
            
            // Verificar redundancias comunes
            if (typeStr.includes('VUELCO_FRONTAL') && typeStr.includes('VUELCO_FRONTAL_CRITICO')) {
                redundancias++;
            }
            if (typeStr.includes('FRENADA_BRUSCA') && typeStr.includes('FRENADA_SEVERA')) {
                redundancias++;
            }
            if (typeStr.includes('ACELERACION_FUERTE') && typeStr.includes('ACELERACION_SEVERA')) {
                redundancias++;
            }
        });

        logger.info(`   Redundancias detectadas: ${redundancias}`);
        if (redundancias === 0) {
            logger.info('   ✅ Canonicalización funcionando correctamente');
        } else {
            logger.info('   ⚠️ Se detectaron redundancias (revisar canonicalización)');
        }

        // 6. Verificar episodios
        logger.info('\n📋 6. Verificando información de episodios...\n');
        
        const eventosConEpisodios = await prisma.stability_events.count({
            where: {
                details: {
                    path: ['episodeStartTs'],
                    not: null
                }
            }
        });

        const eventosConSiMin = await prisma.stability_events.count({
            where: {
                details: {
                    path: ['siMin'],
                    not: null
                }
            }
        });

        const eventosConDetectorVersion = await prisma.stability_events.count({
            where: {
                details: {
                    path: ['detectorVersion'],
                    not: null
                }
            }
        });

        logger.info(`   Eventos con episodeStartTs: ${eventosConEpisodios} (${((eventosConEpisodios / totalEventos) * 100).toFixed(2)}%)`);
        logger.info(`   Eventos con siMin: ${eventosConSiMin} (${((eventosConSiMin / totalEventos) * 100).toFixed(2)}%)`);
        logger.info(`   Eventos con detectorVersion: ${eventosConDetectorVersion} (${((eventosConDetectorVersion / totalEventos) * 100).toFixed(2)}%)`);

        // 7. Verificar duplicados por dedupeKey
        logger.info('\n📋 7. Verificando duplicados por dedupeKey...\n');
        
        const duplicados = await prisma.$queryRaw<Array<{ dedupeKey: string; count: bigint }>>`
            SELECT "dedupeKey", COUNT(*) as count
            FROM stability_events
            WHERE "dedupeKey" IS NOT NULL
            GROUP BY "dedupeKey"
            HAVING COUNT(*) > 1
        `;

        if (duplicados.length === 0) {
            logger.info('   ✅ No hay duplicados por dedupeKey (idempotencia funcionando)');
        } else {
            logger.info(`   ⚠️ Se encontraron ${duplicados.length} dedupeKeys duplicados:`);
            duplicados.forEach(dup => {
                logger.info(`      - ${dup.dedupeKey}: ${dup.count} eventos`);
            });
        }

        // 8. Verificar eventos por severidad
        logger.info('\n📋 8. Distribución por severidad...\n');
        
        const porSeveridad = await prisma.stability_events.groupBy({
            by: ['severity'],
            _count: { id: true }
        });

        porSeveridad.forEach(sev => {
            const porcentaje = ((sev._count.id / totalEventos) * 100).toFixed(2);
            logger.info(`   ${sev.severity || 'NULL'}: ${sev._count.id} eventos (${porcentaje}%)`);
        });

        // 9. Verificar eventos por sesión (últimas 3)
        logger.info('\n📋 9. Eventos por sesión (últimas 3)...\n');
        
        // Obtener las últimas 3 sesiones usando Prisma
        const ultimasSesiones = await prisma.stability_events.findMany({
            select: { session_id: true },
            distinct: ['session_id'],
            orderBy: { timestamp: 'desc' },
            take: 3
        });

        const sessionIds = ultimasSesiones.map(s => s.session_id);

        if (sessionIds.length > 0) {
            for (const sessionId of sessionIds) {
                const total = await prisma.stability_events.count({
                    where: { session_id: sessionId }
                });
                const conDedupe = await prisma.stability_events.count({
                    where: { 
                        session_id: sessionId,
                        dedupeKey: { not: null }
                    }
                });
                const sinDedupe = total - conDedupe;

                logger.info(`   Sesión ${sessionId.substring(0, 8)}...:`);
                logger.info(`      Total: ${total}`);
                logger.info(`      Con dedupeKey: ${conDedupe}`);
                logger.info(`      Sin dedupeKey: ${sinDedupe}`);
            }
        } else {
            logger.info('   No se encontraron sesiones');
        }

        logger.info('\n✅ Verificación completada\n');

    } catch (error: any) {
        logger.error('\n❌ Error verificando eventos:', error.message);
        if (error.code) {
            logger.error('Código de error:', error.code);
        }
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar verificación
verificarEventos();
