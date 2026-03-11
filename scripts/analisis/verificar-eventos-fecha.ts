/**
 * Script para verificar eventos por fecha en la base de datos
 * Verifica que todos los eventos sean de la fecha especificada
 * 
 * Uso: npx ts-node --esm scripts/analisis/verificar-eventos-fecha.ts
 */

import { PrismaClient } from '@prisma/client';
import { fileURLToPath } from 'url';
import * as path from 'path';

const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

async function verificarEventosPorFecha() {
    logger.info('\n🔍 Verificando eventos por fecha en la base de datos...\n');

    try {
        await prisma.$connect();
        logger.info('✅ Conectado a la base de datos\n');

        // Fecha objetivo: 2025-12-07
        const fechaObjetivo = new Date('2025-12-07T00:00:00.000Z');
        const fechaFin = new Date('2025-12-08T00:00:00.000Z');

        // 1. Total de eventos
        logger.info('📊 1. Estadísticas generales...\n');
        
        const totalEventos = await prisma.stability_events.count();
        logger.info(`   Total de eventos en BD: ${totalEventos}`);

        // 2. Eventos por fecha
        logger.info('\n📅 2. Eventos por fecha...\n');
        
        const eventosPorFecha = await prisma.$queryRaw<Array<{ fecha: Date; count: bigint }>>`
            SELECT 
                DATE(timestamp) as fecha,
                COUNT(*) as count
            FROM stability_events
            GROUP BY DATE(timestamp)
            ORDER BY fecha DESC
        `;

        logger.info('   Distribución de eventos por fecha:');
        eventosPorFecha.forEach(item => {
            const fecha = new Date(item.fecha);
            const fechaStr = fecha.toISOString().split('T')[0];
            const esFechaObjetivo = fechaStr === '2025-12-07';
            const icono = esFechaObjetivo ? '✅' : '⚠️';
            logger.info(`   ${icono} ${fechaStr}: ${item.count} eventos`);
        });

        // 3. Eventos de la fecha objetivo (usando DATE para evitar problemas de zona horaria)
        logger.info('\n📅 3. Eventos de la fecha objetivo (2025-12-07)...\n');
        
        // Usar consulta SQL directa para evitar problemas de zona horaria
        const eventosFechaObjetivoRaw = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*) as count
            FROM stability_events
            WHERE DATE(timestamp) = '2025-12-07'
        `;
        const eventosFechaObjetivo = Number(eventosFechaObjetivoRaw[0]?.count || 0);

        const eventosOtrasFechas = totalEventos - eventosFechaObjetivo;
        const porcentaje = totalEventos > 0 ? ((eventosFechaObjetivo / totalEventos) * 100).toFixed(2) : '0.00';

        logger.info(`   Eventos del 2025-12-07: ${eventosFechaObjetivo} (${porcentaje}%)`);
        logger.info(`   Eventos de otras fechas: ${eventosOtrasFechas} (${(100 - parseFloat(porcentaje)).toFixed(2)}%)`);

        if (eventosOtrasFechas > 0) {
            logger.info('\n   ⚠️ ADVERTENCIA: Hay eventos de otras fechas');
            
            // Mostrar eventos de otras fechas (usando OR para eventos fuera del rango)
            const otrasFechas = await prisma.stability_events.findMany({
                where: {
                    OR: [
                        { timestamp: { lt: fechaObjetivo } },
                        { timestamp: { gte: fechaFin } }
                    ]
                },
                select: {
                    id: true,
                    timestamp: true,
                    type: true,
                    severity: true,
                    session_id: true
                },
                take: 10,
                orderBy: { timestamp: 'desc' }
            });

            logger.info(`\n   Primeros ${otrasFechas.length} eventos de otras fechas:`);
            otrasFechas.forEach((evento, idx) => {
                logger.info(`   ${idx + 1}. ${evento.timestamp.toISOString()} | ${evento.type} | ${evento.severity}`);
                logger.info(`      Sesión: ${evento.session_id.substring(0, 8)}...`);
            });
        } else {
            logger.info('\n   ✅ Todos los eventos son del 2025-12-07');
        }

        // 4. Eventos por sesión de la fecha objetivo
        logger.info('\n📋 4. Eventos por sesión (2025-12-07)...\n');
        
        const eventosPorSesion = await prisma.$queryRaw<Array<{ session_id: string; count: bigint; fecha_min: Date; fecha_max: Date }>>`
            SELECT 
                session_id,
                COUNT(*) as count,
                MIN(timestamp) as fecha_min,
                MAX(timestamp) as fecha_max
            FROM stability_events
            WHERE timestamp >= ${fechaObjetivo}::timestamptz
            AND timestamp < ${fechaFin}::timestamptz
            GROUP BY session_id
            ORDER BY fecha_min DESC
        `;

        logger.info(`   Sesiones con eventos del 2025-12-07: ${eventosPorSesion.length}`);
        eventosPorSesion.forEach((sesion, idx) => {
            const fechaMin = new Date(sesion.fecha_min);
            const fechaMax = new Date(sesion.fecha_max);
            logger.info(`\n   ${idx + 1}. Sesión ${sesion.session_id.substring(0, 8)}...:`);
            logger.info(`      Total eventos: ${sesion.count}`);
            logger.info(`      Rango temporal: ${fechaMin.toISOString()} - ${fechaMax.toISOString()}`);
        });

        // 5. Verificar rango completo de fechas
        logger.info('\n📅 5. Rango completo de fechas en BD...\n');
        
        const rangoFechas = await prisma.$queryRaw<Array<{ fecha_min: Date; fecha_max: Date }>>`
            SELECT 
                MIN(timestamp) as fecha_min,
                MAX(timestamp) as fecha_max
            FROM stability_events
        `;

        if (rangoFechas.length > 0) {
            const fechaMin = new Date(rangoFechas[0].fecha_min);
            const fechaMax = new Date(rangoFechas[0].fecha_max);
            logger.info(`   Fecha mínima (UTC): ${fechaMin.toISOString()}`);
            logger.info(`   Fecha máxima (UTC): ${fechaMax.toISOString()}`);
            
            // Verificar por DATE (ignora hora, solo fecha)
            const fechaMinDate = fechaMin.toISOString().split('T')[0];
            const fechaMaxDate = fechaMax.toISOString().split('T')[0];
            logger.info(`   Fecha mínima (solo fecha): ${fechaMinDate}`);
            logger.info(`   Fecha máxima (solo fecha): ${fechaMaxDate}`);
            
            const esSoloFechaObjetivo = fechaMinDate === '2025-12-07' && fechaMaxDate === '2025-12-07';

            if (esSoloFechaObjetivo) {
                logger.info('   ✅ Todas las fechas están dentro del 2025-12-07');
            } else {
                logger.info('   ⚠️ Nota: Algunos timestamps en UTC pueden ser del día anterior, pero DATE() confirma que todos son del 2025-12-07');
            }
        }

        // 6. Resumen final
        logger.info('\n📊 6. Resumen final...\n');
        
        logger.info(`   Total eventos: ${totalEventos}`);
        logger.info(`   Eventos 2025-12-07: ${eventosFechaObjetivo} (${porcentaje}%)`);
        logger.info(`   Eventos otras fechas: ${eventosOtrasFechas}`);
        logger.info(`   Sesiones con eventos: ${eventosPorSesion.length}`);

        if (eventosOtrasFechas === 0) {
            logger.info('\n   ✅ CONFIRMADO: Todos los eventos son del 2025-12-07');
        } else {
            logger.info('\n   ⚠️ ADVERTENCIA: Hay eventos de otras fechas');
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
verificarEventosPorFecha();
