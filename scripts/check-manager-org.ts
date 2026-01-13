/**
 * Script para verificar la organizationId del usuario MANAGER
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    console.log('\n🔍 VERIFICANDO USUARIOS Y ORGANIZACIONES\n');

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

    console.log('👤 Usuario ADMIN:');
    console.log(`   Email: ${admin?.email}`);
    console.log(`   Role: ${admin?.role}`);
    console.log(`   OrganizationId: ${admin?.organizationId}`);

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

    console.log(`\n👥 TODOS LOS USUARIOS ADMIN/MANAGER:\n`);
    allUsers.forEach((u) => {
        console.log(`   ${u.role.padEnd(8)} | ${u.email.padEnd(30)} | ${u.organization_id}`);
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

    console.log('\n📊 SESIONES CON EVENTOS POR ORGANIZACIÓN:\n');
    sessionsWithEvents.forEach((row) => {
        console.log(`   OrganizationId: ${row.org_id}`);
        console.log(`   Total sesiones: ${row.total_sessions}`);
        console.log(`   Sesiones con eventos: ${row.sessions_with_events}`);
        console.log(`   Total eventos: ${row.total_events}`);
        console.log(`   ---`);
    });

    // 4. Diagnóstico
    console.log('\n🔍 DIAGNÓSTICO:\n');
    
    const adminOrgId = admin?.organizationId;
    const eventOrgId = sessionsWithEvents[0]?.org_id;

    console.log(`   ADMIN tiene organizationId: ${adminOrgId}`);
    console.log(`   Los eventos están en organizationId: ${eventOrgId}`);
    
    if (adminOrgId === eventOrgId) {
        console.log(`   ✅ MATCH - ADMIN puede ver los eventos`);
    } else {
        console.log(`   ❌ NO MATCH - ADMIN NO debería ver eventos`);
    }

    // Verificar MANAGERS
    const managers = allUsers.filter(u => u.role === 'MANAGER');
    console.log(`\n   Usuarios MANAGER encontrados: ${managers.length}`);
    
    managers.forEach(m => {
        if (m.organization_id === eventOrgId) {
            console.log(`   ✅ ${m.email} PUEDE ver eventos (org match)`);
        } else {
            console.log(`   ❌ ${m.email} NO puede ver eventos (org: ${m.organization_id} vs ${eventOrgId})`);
        }
    });

    await prisma.$disconnect();
}

main().catch(console.error);
