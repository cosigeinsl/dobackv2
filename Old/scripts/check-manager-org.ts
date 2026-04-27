/**
 * Script para verificar la organizationId del usuario MANAGER
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

async function main() {
    logger.info('\n🔍 VERIFICANDO USUARIOS Y ORGANIZACIONES\n');

    // 1. Buscar usuario ADMIN (ahermoso@rugexport.de)
    const admin = await prisma.user.findUnique({
        where: { email: 'ahermoso@rugexport.de' },
        select: {
            id: true,
            email: true,
            role: true,
            organizationId: true
        }
    });

    logger.info('👤 Usuario ADMIN:');
    logger.info(`   Email: ${admin?.email}`);
    logger.info(`   Role: ${admin?.role}`);
    logger.info(`   OrganizationId: ${admin?.organizationId}`);

    // 2. Buscar todos los usuarios con role
    const allUsers = await prisma.$queryRaw<Array<{
        email: string;
        role: string;
        organization_id: string | null;
    }>>`
        SELECT email, role, "organizationId" as organization_id
        FROM "User"
        WHERE role IN ('ADMIN', 'MANAGER')
        ORDER BY role, email
    `;

    logger.info(`\n👥 TODOS LOS USUARIOS ADMIN/MANAGER:\n`);
    allUsers.forEach((u) => {
        logger.info(`   ${u.role.padEnd(8)} | ${u.email.padEnd(30)} | ${u.organization_id}`);
    });

    // 3. Verificar sesiones con eventos
    const sessionsWithEvents = await prisma.$queryRaw<Array<{
        org_id: string;
        total_sessions: bigint;
        sessions_with_events: bigint;
        total_events: bigint;
    }>>`
        SELECT 
            s."organizationId" as org_id,
            COUNT(DISTINCT s.id) as total_sessions,
            COUNT(DISTINCT CASE WHEN se.id IS NOT NULL THEN s.id END) as sessions_with_events,
            COUNT(se.id) as total_events
        FROM "Session" s
        LEFT JOIN stability_events se ON se.session_id = s.id
        GROUP BY s."organizationId"
        ORDER BY total_events DESC
    `;

    logger.info('\n📊 SESIONES CON EVENTOS POR ORGANIZACIÓN:\n');
    sessionsWithEvents.forEach((row) => {
        logger.info(`   OrganizationId: ${row.org_id}`);
        logger.info(`   Total sesiones: ${row.total_sessions}`);
        logger.info(`   Sesiones con eventos: ${row.sessions_with_events}`);
        logger.info(`   Total eventos: ${row.total_events}`);
        logger.info(`   ---`);
    });

    // 4. Diagnóstico
    logger.info('\n🔍 DIAGNÓSTICO:\n');
    
    const adminOrgId = admin?.organizationId;
    const eventOrgId = sessionsWithEvents[0]?.org_id;

    logger.info(`   ADMIN tiene organizationId: ${adminOrgId}`);
    logger.info(`   Los eventos están en organizationId: ${eventOrgId}`);
    
    if (adminOrgId === eventOrgId) {
        logger.info(`   ✅ MATCH - ADMIN puede ver los eventos`);
    } else {
        logger.info(`   ❌ NO MATCH - ADMIN NO debería ver eventos`);
    }

    // Verificar MANAGERS
    const managers = allUsers.filter(u => u.role === 'MANAGER');
    logger.info(`\n   Usuarios MANAGER encontrados: ${managers.length}`);
    
    managers.forEach(m => {
        if (m.organization_id === eventOrgId) {
            logger.info(`   ✅ ${m.email} PUEDE ver eventos (org match)`);
        } else {
            logger.info(`   ❌ ${m.email} NO puede ver eventos (org: ${m.organization_id} vs ${eventOrgId})`);
        }
    });

    await prisma.$disconnect();
}

main().catch((err) => logger.error(err));
