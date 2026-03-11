/**
 * Script para regenerar eventos usando el endpoint de la API
 * Evita problemas de imports de módulos
 */

import { PrismaClient } from '@prisma/client';
import fetch from 'node-fetch';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

// Configuración
const API_BASE_URL = process.env.API_URL || 'http://localhost:9998';
const API_TOKEN = process.env.API_TOKEN || ''; // Necesitarás un token válido

async function regenerateEventsViaAPI(limit?: number) {
    logger.info('🔄 Regenerando eventos usando API...\n');

    try {
        await prisma.$connect();
        logger.info('✅ Conectado a base de datos\n');

        // Obtener sesiones con eventos existentes
        let query = `
            SELECT DISTINCT s.id, s."startTime", s."organizationId"
            FROM "Session" s
            INNER JOIN stability_events e ON e.session_id = s.id
            ORDER BY s."startTime" DESC
        `;
        
        if (limit) {
            query += ` LIMIT ${limit}`;
        }

        const sessions = await prisma.$queryRawUnsafe<Array<{
            id: string;
            startTime: Date;
            organizationId: string;
        }>>(query);

        logger.info(`📊 Sesiones encontradas: ${sessions.length}\n`);

        if (sessions.length === 0) {
            logger.info('ℹ️ No hay sesiones con eventos para regenerar');
            return;
        }

        // Agrupar por organización
        const sessionsByOrg = new Map<string, string[]>();
        for (const session of sessions) {
            if (!sessionsByOrg.has(session.organizationId)) {
                sessionsByOrg.set(session.organizationId, []);
            }
            sessionsByOrg.get(session.organizationId)!.push(session.id);
        }

        logger.info(`📊 Organizaciones: ${sessionsByOrg.size}\n`);

        // Si no hay token, usar método directo con Prisma
        if (!API_TOKEN) {
            logger.info('⚠️ No hay API_TOKEN configurado, usando método directo...\n');
            await regenerateEventsDirect(sessions);
            return;
        }

        // Usar API (requiere token)
        for (const [orgId, sessionIds] of sessionsByOrg.entries()) {
            logger.info(`🔄 Procesando organización ${orgId} (${sessionIds.length} sesiones)...`);
            
            for (let i = 0; i < sessionIds.length; i++) {
                const sessionId = sessionIds[i];
                const progress = `[${i + 1}/${sessionIds.length}]`;

                try {
                    const response = await fetch(`${API_BASE_URL}/api/generate-events/session/${sessionId}`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${API_TOKEN}`,
                            'X-Organization-Id': orgId
                        },
                        body: JSON.stringify({ force: true })
                    });

                    if (response.ok) {
                        const data = await response.json();
                        logger.info(`${progress} ✅ Sesión ${sessionId.substring(0, 8)}...: ${data.data?.eventosNuevos || 0} eventos`);
                    } else {
                        logger.error(`${progress} ❌ Error en sesión ${sessionId}: ${response.statusText}`);
                    }
                } catch (error: any) {
                    logger.error(`${progress} ❌ Error: ${error.message}`);
                }
            }
        }

    } catch (error: any) {
        logger.error('❌ Error:', error.message);
    } finally {
        await prisma.$disconnect();
        process.exit(0);
    }
}

async function regenerateEventsDirect(sessions: Array<{ id: string; organizationId: string }>) {
    // Importar dinámicamente desde el directorio backend
    const backendPath = process.cwd() + '/backend';
    process.chdir(backendPath);
    
    try {
        const { EventDetectorWithGPS } = await import('../src/services/EventDetectorWithGPS');
        const detector = new EventDetectorWithGPS();

        let processed = 0;
        let totalEvents = 0;
        let frontalEvents = 0;

        for (let i = 0; i < sessions.length; i++) {
            const session = sessions[i];
            const progress = `[${i + 1}/${sessions.length}]`;

            try {
                // Eliminar eventos existentes
                await prisma.stability_events.deleteMany({
                    where: { session_id: session.id }
                });

                // Regenerar eventos
                const resultado = await detector.detectarYGuardarEventos(session.id);

                // Contar eventos frontales
                const frontalCount = await prisma.stability_events.count({
                    where: {
                        session_id: session.id,
                        type: { contains: 'FRONTAL' }
                    }
                });

                totalEvents += resultado.guardados;
                frontalEvents += frontalCount;

                if (resultado.guardados > 0) {
                    logger.info(`${progress} ✅ Sesión ${session.id.substring(0, 8)}...: ${resultado.guardados} eventos (${frontalCount} frontales)`);
                }

                processed++;

                if (processed % 5 === 0) {
                    logger.info(`   Progreso: ${processed}/${sessions.length}`);
                }

            } catch (error: any) {
                logger.error(`${progress} ❌ Error: ${error.message}`);
            }
        }

        logger.info('\n📊 Resumen:');
        logger.info(`   Sesiones procesadas: ${processed}`);
        logger.info(`   Total eventos: ${totalEvents}`);
        logger.info(`   Eventos frontales: ${frontalEvents}`);

    } finally {
        process.chdir(process.cwd().replace('/backend', ''));
    }
}

// Parsear argumentos
const args = process.argv.slice(2);
const limitArg = args.find(arg => arg.startsWith('--limit='));
const limit = limitArg ? parseInt(limitArg.split('=')[1]) : undefined;

regenerateEventsViaAPI(limit).catch((err) => logger.error(err));
