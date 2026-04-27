/**
 * Script para verificar la integridad completa de los eventos guardados
 * Verifica que todos los campos necesarios estén presentes y correctos
 * 
 * Uso: npx ts-node --esm scripts/analisis/verificar-integridad-eventos.ts
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

async function verificarIntegridad() {
    logger.info('\n🔍 Verificando integridad completa de eventos guardados...\n');

    try {
        await prisma.$connect();
        logger.info('✅ Conectado a la base de datos\n');

        const totalEventos = await prisma.stability_events.count();
        logger.info(`📊 Total de eventos: ${totalEventos}\n`);

        // 1. Verificar campos obligatorios
        logger.info('📋 1. Verificando campos obligatorios...\n');
        
        const camposNulos = await prisma.$queryRaw<Array<{
            sin_session_id: bigint;
            sin_timestamp: bigint;
            sin_type: bigint;
            sin_severity: bigint;
            sin_dedupe_key: bigint;
        }>>`
            SELECT 
                COUNT(*) FILTER (WHERE session_id IS NULL) as sin_session_id,
                COUNT(*) FILTER (WHERE timestamp IS NULL) as sin_timestamp,
                COUNT(*) FILTER (WHERE type IS NULL) as sin_type,
                COUNT(*) FILTER (WHERE severity IS NULL) as sin_severity,
                COUNT(*) FILTER (WHERE "dedupeKey" IS NULL) as sin_dedupe_key
            FROM stability_events
        `;

        const sinSessionId = Number(camposNulos[0]?.sin_session_id || 0);
        const sinTimestamp = Number(camposNulos[0]?.sin_timestamp || 0);
        const sinType = Number(camposNulos[0]?.sin_type || 0);
        const sinSeverity = Number(camposNulos[0]?.sin_severity || 0);
        const sinDedupeKey = Number(camposNulos[0]?.sin_dedupe_key || 0);

        logger.info(`   Eventos sin session_id: ${sinSessionId}`);
        logger.info(`   Eventos sin timestamp: ${sinTimestamp}`);
        logger.info(`   Eventos sin type: ${sinType}`);
        logger.info(`   Eventos sin severity: ${sinSeverity}`);
        logger.info(`   Eventos sin dedupeKey: ${sinDedupeKey}`);

        if (sinSessionId === 0 && sinTimestamp === 0 && sinType === 0 && sinSeverity === 0 && sinDedupeKey === 0) {
            logger.info('   ✅ Todos los campos obligatorios están presentes');
        } else {
            logger.info('   ⚠️ Hay campos obligatorios faltantes');
        }

        // 2. Verificar información de episodios en details (TODOS los eventos)
        logger.info('\n📋 2. Verificando información de episodios en details...\n');
        
        const eventosConDetails = await prisma.stability_events.findMany({
            select: {
                id: true,
                details: true
            }
        });

        let conEpisodeStartTs = 0;
        let conEpisodeEndTs = 0;
        let conSiMin = 0;
        let conSiMinTs = 0;
        let conSiAvg = 0;
        let conTypes = 0;
        let conTypePrimary = 0;
        let conSamplesCount = 0;
        let conDetectorVersion = 0;
        let conWindowStrategy = 0;

        eventosConDetails.forEach(evento => {
            const details = evento.details as any;
            if (details?.episodeStartTs) conEpisodeStartTs++;
            if (details?.episodeEndTs) conEpisodeEndTs++;
            if (details?.siMin !== undefined && details?.siMin !== null) conSiMin++;
            if (details?.siMinTs) conSiMinTs++;
            if (details?.siAvg !== undefined && details?.siAvg !== null) conSiAvg++;
            if (Array.isArray(details?.types) && details.types.length > 0) conTypes++;
            if (details?.typePrimary) conTypePrimary++;
            if (details?.samplesCount !== undefined && details?.samplesCount !== null) conSamplesCount++;
            if (details?.detectorVersion) conDetectorVersion++;
            if (details?.windowStrategy) conWindowStrategy++;
        });

        const porcentaje = (count: number) => ((count / totalEventos) * 100).toFixed(2);

        logger.info(`   Eventos con episodeStartTs: ${conEpisodeStartTs} (${porcentaje(conEpisodeStartTs)}%)`);
        logger.info(`   Eventos con episodeEndTs: ${conEpisodeEndTs} (${porcentaje(conEpisodeEndTs)}%)`);
        logger.info(`   Eventos con siMin: ${conSiMin} (${porcentaje(conSiMin)}%)`);
        logger.info(`   Eventos con siMinTs: ${conSiMinTs} (${porcentaje(conSiMinTs)}%)`);
        logger.info(`   Eventos con siAvg: ${conSiAvg} (${porcentaje(conSiAvg)}%)`);
        logger.info(`   Eventos con types (array): ${conTypes} (${porcentaje(conTypes)}%)`);
        logger.info(`   Eventos con typePrimary: ${conTypePrimary} (${porcentaje(conTypePrimary)}%)`);
        logger.info(`   Eventos con samplesCount: ${conSamplesCount} (${porcentaje(conSamplesCount)}%)`);
        logger.info(`   Eventos con detectorVersion: ${conDetectorVersion} (${porcentaje(conDetectorVersion)}%)`);
        logger.info(`   Eventos con windowStrategy: ${conWindowStrategy} (${porcentaje(conWindowStrategy)}%)`);

        if (conEpisodeStartTs === totalEventos && conEpisodeEndTs === totalEventos && 
            conSiMin === totalEventos && conTypes === totalEventos && conDetectorVersion === totalEventos) {
            logger.info('   ✅ Todos los eventos tienen información completa de episodios');
        } else {
            logger.info('   ⚠️ Algunos eventos no tienen información completa de episodios');
        }

        // 3. Verificar coherencia de datos
        logger.info('\n📋 3. Verificando coherencia de datos...\n');
        
        const eventosMuestra = await prisma.stability_events.findMany({
            select: {
                id: true,
                timestamp: true,
                type: true,
                severity: true,
                dedupeKey: true,
                details: true
            },
            take: 10,
            orderBy: { timestamp: 'desc' }
        });

        let erroresCoherencia = 0;
        eventosMuestra.forEach((evento, idx) => {
            const details = evento.details as any;
            const problemas: string[] = [];

            // Verificar que episodeStartTs <= episodeEndTs
            if (details?.episodeStartTs && details?.episodeEndTs) {
                if (details.episodeStartTs > details.episodeEndTs) {
                    problemas.push('episodeStartTs > episodeEndTs');
                }
            }

            // Verificar que siMin está en el rango válido
            if (details?.siMin !== undefined && details?.siMin !== null) {
                if (details.siMin < 0 || details.siMin > 1) {
                    problemas.push(`siMin fuera de rango: ${details.siMin}`);
                }
            }

            // Verificar que types es un array y no está vacío
            if (!Array.isArray(details?.types) || details?.types?.length === 0) {
                problemas.push('types no es un array válido');
            }

            // Verificar que typePrimary está en types
            if (details?.typePrimary && Array.isArray(details?.types)) {
                if (!details.types.includes(details.typePrimary)) {
                    problemas.push(`typePrimary (${details.typePrimary}) no está en types`);
                }
            }

            // Verificar que type (string) contiene los tipos de types (array)
            if (evento.type && Array.isArray(details?.types)) {
                const tiposEnString = evento.type.split(',');
                const tiposFaltantes = details.types.filter((t: string) => 
                    !tiposEnString.some(ts => ts.trim() === t.trim())
                );
                if (tiposFaltantes.length > 0) {
                    problemas.push(`types en array no coinciden con type string`);
                }
            }

            if (problemas.length > 0) {
                erroresCoherencia++;
                logger.info(`   ⚠️ Evento ${idx + 1} (${evento.id.substring(0, 8)}...):`);
                problemas.forEach(p => logger.info(`      - ${p}`));
            }
        });

        if (erroresCoherencia === 0) {
            logger.info(`   ✅ Los primeros ${eventosMuestra.length} eventos tienen datos coherentes`);
        } else {
            logger.info(`   ⚠️ Se encontraron ${erroresCoherencia} eventos con problemas de coherencia`);
        }

        // 4. Verificar duplicados
        logger.info('\n📋 4. Verificando duplicados...\n');
        
        const duplicadosDedupeKey = await prisma.$queryRaw<Array<{ dedupeKey: string; count: bigint }>>`
            SELECT "dedupeKey", COUNT(*) as count
            FROM stability_events
            WHERE "dedupeKey" IS NOT NULL
            GROUP BY "dedupeKey"
            HAVING COUNT(*) > 1
        `;

        if (duplicadosDedupeKey.length === 0) {
            logger.info('   ✅ No hay duplicados por dedupeKey');
        } else {
            logger.info(`   ⚠️ Se encontraron ${duplicadosDedupeKey.length} dedupeKeys duplicados:`);
            duplicadosDedupeKey.forEach(dup => {
                logger.info(`      - ${dup.dedupeKey}: ${dup.count} eventos`);
            });
        }

        // 5. Verificar ejemplos de eventos completos
        logger.info('\n📋 5. Ejemplos de eventos completos...\n');
        
        const eventosEjemplo = await prisma.stability_events.findMany({
            select: {
                id: true,
                timestamp: true,
                type: true,
                severity: true,
                dedupeKey: true,
                details: true,
                lat: true,
                lon: true,
                speed: true
            },
            take: 3,
            orderBy: { timestamp: 'desc' }
        });

        eventosEjemplo.forEach((evento, idx) => {
            const details = evento.details as any;
            logger.info(`   Evento ${idx + 1}:`);
            logger.info(`      ID: ${evento.id.substring(0, 8)}...`);
            logger.info(`      Timestamp: ${evento.timestamp.toISOString()}`);
            logger.info(`      Type: ${evento.type}`);
            logger.info(`      Severity: ${evento.severity}`);
            logger.info(`      DedupeKey: ${evento.dedupeKey?.substring(0, 16)}...`);
            logger.info(`      GPS: ${evento.lat !== null && evento.lon !== null ? '✅' : '❌'} (${evento.lat}, ${evento.lon})`);
            logger.info(`      Speed: ${evento.speed !== null ? evento.speed + ' km/h' : 'N/A'}`);
            if (details) {
                logger.info(`      Episodio: ${details.episodeStartTs ? new Date(details.episodeStartTs).toISOString() : 'N/A'} - ${details.episodeEndTs ? new Date(details.episodeEndTs).toISOString() : 'N/A'}`);
                logger.info(`      Duración: ${details.episodeStartTs && details.episodeEndTs ? (details.episodeEndTs - details.episodeStartTs) + 'ms' : 'N/A'}`);
                logger.info(`      SI min: ${details.siMin !== undefined ? details.siMin : 'N/A'}`);
                logger.info(`      SI avg: ${details.siAvg !== undefined ? details.siAvg : 'N/A'}`);
                logger.info(`      Types (array): ${Array.isArray(details.types) ? details.types.join(', ') : 'N/A'}`);
                logger.info(`      Type primary: ${details.typePrimary || 'N/A'}`);
                logger.info(`      Samples: ${details.samplesCount !== undefined ? details.samplesCount : 'N/A'}`);
                logger.info(`      Detector: ${details.detectorVersion || 'N/A'}`);
                logger.info(`      Strategy: ${details.windowStrategy || 'N/A'}`);
            }
            logger.info('');
        });

        // 6. Resumen final
        logger.info('📊 6. Resumen final...\n');
        
        const eventosCompletos = conEpisodeStartTs === totalEventos && 
                                 conEpisodeEndTs === totalEventos && 
                                 conSiMin === totalEventos && 
                                 conTypes === totalEventos && 
                                 conDetectorVersion === totalEventos &&
                                 sinDedupeKey === 0;

        if (eventosCompletos && erroresCoherencia === 0 && duplicadosDedupeKey.length === 0) {
            logger.info('   ✅ TODOS LOS EVENTOS ESTÁN GUARDADOS CORRECTAMENTE');
            logger.info('   ✅ Todos los campos obligatorios presentes');
            logger.info('   ✅ Información de episodios completa');
            logger.info('   ✅ Datos coherentes');
            logger.info('   ✅ Sin duplicados');
        } else {
            logger.info('   ⚠️ Se encontraron algunos problemas:');
            if (sinDedupeKey > 0) logger.info(`      - ${sinDedupeKey} eventos sin dedupeKey`);
            if (conEpisodeStartTs < totalEventos) logger.info(`      - ${totalEventos - conEpisodeStartTs} eventos sin episodeStartTs`);
            if (erroresCoherencia > 0) logger.info(`      - ${erroresCoherencia} eventos con problemas de coherencia`);
            if (duplicadosDedupeKey.length > 0) logger.info(`      - ${duplicadosDedupeKey.length} dedupeKeys duplicados`);
        }

        logger.info('\n✅ Verificación completada\n');

    } catch (error: any) {
        logger.error('\n❌ Error verificando integridad:', error.message);
        if (error.code) {
            logger.error('Código de error:', error.code);
        }
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar verificación
verificarIntegridad();
